package com.velora.transaction.service;

import com.velora.category.entity.TransactionType;
import com.velora.common.exception.ApiException;
import com.velora.transaction.dto.BalanceSummaryResponse;
import com.velora.transaction.dto.CreateFinancialProfileRequest;
import com.velora.transaction.dto.FinancialProfileResponse;
import com.velora.transaction.dto.UpdateFinancialProfileRequest;
import com.velora.transaction.entity.FinancialProfile;
import com.velora.transaction.repository.FinancialProfileRepository;
import com.velora.transaction.repository.TransactionRepository;
import com.velora.transaction.repository.TypeAggregate;
import com.velora.user.dto.UserProfileResponse;
import com.velora.user.service.UserService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class FinancialProfileService {

    private static final BigDecimal ZERO_MONEY = BigDecimal.ZERO.setScale(2, RoundingMode.UNNECESSARY);

    private final FinancialProfileRepository financialProfileRepository;
    private final TransactionRepository transactionRepository;
    private final UserService userService;

    public FinancialProfileService(
            FinancialProfileRepository financialProfileRepository,
            TransactionRepository transactionRepository,
            UserService userService
    ) {
        this.financialProfileRepository = financialProfileRepository;
        this.transactionRepository = transactionRepository;
        this.userService = userService;
    }

    @Transactional
    public FinancialProfileResponse createProfile(UUID userId, CreateFinancialProfileRequest request) {
        userService.findActiveUserById(userId);
        if (financialProfileRepository.existsByUserId(userId)) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "FINANCIAL_PROFILE_ALREADY_EXISTS",
                    "Financial profile is already configured. Update it instead."
            );
        }

        try {
            FinancialProfile profile = new FinancialProfile(
                    userId, request.openingBalance(), request.openingBalanceDate());
            profile.setLowBalanceThreshold(request.lowBalanceThreshold());
            FinancialProfile saved = financialProfileRepository.saveAndFlush(profile);
            return FinancialProfileResponse.from(saved);
        } catch (DataIntegrityViolationException ex) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "FINANCIAL_PROFILE_ALREADY_EXISTS",
                    "Financial profile is already configured. Update it instead."
            );
        }
    }

    @Transactional(readOnly = true)
    public FinancialProfileResponse getProfile(UUID userId) {
        userService.findActiveUserById(userId);
        FinancialProfile profile = financialProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "FINANCIAL_PROFILE_NOT_FOUND",
                        "Financial profile has not been configured yet."
                ));
        return FinancialProfileResponse.from(profile);
    }

    @Transactional
    public FinancialProfileResponse updateProfile(UUID userId, UpdateFinancialProfileRequest request) {
        userService.findActiveUserById(userId);
        FinancialProfile profile = financialProfileRepository.findByUserId(userId)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "FINANCIAL_PROFILE_NOT_FOUND",
                        "Financial profile has not been configured yet."
                ));

        if (request.openingBalance() == null
                && request.openingBalanceDate() == null
                && request.lowBalanceThreshold() == null
                && !Boolean.TRUE.equals(request.clearLowBalanceThreshold())) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "VALIDATION_ERROR",
                    "Provide an opening balance, opening balance date, or low balance threshold to update."
            );
        }

        if (request.openingBalance() != null) {
            profile.setOpeningBalance(request.openingBalance());
        }
        if (request.openingBalanceDate() != null) {
            profile.setOpeningBalanceDate(request.openingBalanceDate());
        }
        if (Boolean.TRUE.equals(request.clearLowBalanceThreshold())) {
            profile.setLowBalanceThreshold(null);
        } else if (request.lowBalanceThreshold() != null) {
            profile.setLowBalanceThreshold(request.lowBalanceThreshold());
        }

        return FinancialProfileResponse.from(financialProfileRepository.saveAndFlush(profile));
    }

    @Transactional(readOnly = true)
    public Optional<FinancialProfile> findProfileEntity(UUID userId) {
        return financialProfileRepository.findByUserId(userId);
    }

    @Transactional(readOnly = true)
    public Optional<BigDecimal> computeTrackedBalanceAsOf(UUID userId, LocalDate asOfDate) {
        Optional<FinancialProfile> optionalProfile = financialProfileRepository.findByUserId(userId);
        if (optionalProfile.isEmpty()) {
            return Optional.empty();
        }
        FinancialProfile profile = optionalProfile.get();
        if (asOfDate.isBefore(profile.getOpeningBalanceDate())) {
            return Optional.empty();
        }
        BigDecimal openingBalance = profile.getOpeningBalance().setScale(2, RoundingMode.HALF_UP);
        List<TypeAggregate> aggregates = transactionRepository.aggregateEligibleTotalsByTypeUpTo(
                userId,
                profile.getOpeningBalanceDate(),
                asOfDate
        );
        BigDecimal totalIncome = ZERO_MONEY;
        BigDecimal totalExpenses = ZERO_MONEY;
        for (TypeAggregate aggregate : aggregates) {
            BigDecimal amount = aggregate.totalAmount() != null
                    ? aggregate.totalAmount().setScale(2, RoundingMode.HALF_UP)
                    : ZERO_MONEY;
            if (aggregate.type() == TransactionType.INCOME) {
                totalIncome = totalIncome.add(amount);
            } else if (aggregate.type() == TransactionType.EXPENSE) {
                totalExpenses = totalExpenses.add(amount);
            }
        }
        return Optional.of(openingBalance.add(totalIncome).subtract(totalExpenses).setScale(2, RoundingMode.HALF_UP));
    }

    @Transactional(readOnly = true)
    public Optional<LocalDate> findOpeningBalanceDate(UUID userId) {
        return financialProfileRepository.findByUserId(userId)
                .map(FinancialProfile::getOpeningBalanceDate);
    }

    @Transactional(readOnly = true)
    public BalanceSummaryResponse getBalanceSummary(UUID userId) {
        UserProfileResponse userProfile = userService.getCurrentUserProfile(userId);
        String preferredCurrency = userProfile.preferences().preferredCurrency();

        Optional<FinancialProfile> optionalProfile = financialProfileRepository.findByUserId(userId);
        if (optionalProfile.isEmpty()) {
            return new BalanceSummaryResponse(
                    false,
                    ZERO_MONEY,
                    null,
                    ZERO_MONEY,
                    ZERO_MONEY,
                    ZERO_MONEY,
                    0L,
                    preferredCurrency,
                    BalanceSummaryResponse.DEFAULT_DISCLAIMER
            );
        }

        FinancialProfile profile = optionalProfile.get();
        BigDecimal openingBalance = profile.getOpeningBalance().setScale(2, RoundingMode.HALF_UP);
        List<TypeAggregate> aggregates = transactionRepository.aggregateEligibleTotalsByType(
                userId,
                profile.getOpeningBalanceDate()
        );

        BigDecimal totalIncome = ZERO_MONEY;
        BigDecimal totalExpenses = ZERO_MONEY;
        long eligibleCount = 0L;

        for (TypeAggregate aggregate : aggregates) {
            BigDecimal amount = aggregate.totalAmount() != null
                    ? aggregate.totalAmount().setScale(2, RoundingMode.HALF_UP)
                    : ZERO_MONEY;
            if (aggregate.type() == TransactionType.INCOME) {
                totalIncome = totalIncome.add(amount);
            } else if (aggregate.type() == TransactionType.EXPENSE) {
                totalExpenses = totalExpenses.add(amount);
            }
            eligibleCount += aggregate.transactionCount();
        }

        BigDecimal trackedBalance = openingBalance
                .add(totalIncome)
                .subtract(totalExpenses)
                .setScale(2, RoundingMode.HALF_UP);

        return new BalanceSummaryResponse(
                true,
                openingBalance,
                profile.getOpeningBalanceDate(),
                totalIncome,
                totalExpenses,
                trackedBalance,
                eligibleCount,
                preferredCurrency,
                BalanceSummaryResponse.DEFAULT_DISCLAIMER
        );
    }
}
