package com.velora.transaction.service;

import com.velora.category.entity.Category;
import com.velora.category.entity.TransactionType;
import com.velora.category.service.CategoryService;
import com.velora.common.api.PagedResponse;
import com.velora.common.exception.ApiException;
import com.velora.transaction.dto.CreateTransactionRequest;
import com.velora.transaction.dto.TransactionResponse;
import com.velora.transaction.dto.UpdateTransactionRequest;
import com.velora.transaction.entity.PaymentMethod;
import com.velora.transaction.entity.Transaction;
import com.velora.transaction.repository.TransactionRepository;
import com.velora.user.service.UserService;
import jakarta.persistence.criteria.Predicate;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TransactionService {

    private static final int MAX_PAGE_SIZE = 100;
    private static final int DEFAULT_PAGE_SIZE = 20;

    private final TransactionRepository transactionRepository;
    private final CategoryService categoryService;
    private final FinancialProfileService financialProfileService;
    private final UserService userService;

    public TransactionService(
            TransactionRepository transactionRepository,
            CategoryService categoryService,
            FinancialProfileService financialProfileService,
            UserService userService
    ) {
        this.transactionRepository = transactionRepository;
        this.categoryService = categoryService;
        this.financialProfileService = financialProfileService;
        this.userService = userService;
    }

    @Transactional
    public TransactionResponse createTransaction(UUID userId, CreateTransactionRequest request) {
        userService.findActiveUserById(userId);
        Category category = categoryService.requireAccessibleCategoryForType(
                userId,
                request.categoryId(),
                request.type()
        );

        Transaction transaction = new Transaction(
                userId,
                request.type(),
                request.amount(),
                request.description(),
                category.getId(),
                request.paymentMethod(),
                request.merchantOrPayee(),
                request.transactionDate(),
                request.notes()
        );
        Transaction saved = transactionRepository.saveAndFlush(transaction);
        LocalDate openingBalanceDate = financialProfileService.findOpeningBalanceDate(userId).orElse(null);
        return TransactionResponse.from(saved, category.getName(), openingBalanceDate);
    }

    @Transactional(readOnly = true)
    public TransactionResponse getTransaction(UUID userId, UUID transactionId) {
        userService.findActiveUserById(userId);
        Transaction transaction = transactionRepository.findByIdAndUserId(transactionId, userId)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "TRANSACTION_NOT_FOUND",
                        "Transaction was not found."
                ));
        Map<UUID, String> categoryNames = categoryService.getCategoryNamesByIds(
                userId,
                List.of(transaction.getCategoryId())
        );
        LocalDate openingBalanceDate = financialProfileService.findOpeningBalanceDate(userId).orElse(null);
        return TransactionResponse.from(
                transaction,
                categoryNames.getOrDefault(transaction.getCategoryId(), "Uncategorized"),
                openingBalanceDate
        );
    }

    @Transactional(readOnly = true)
    public PagedResponse<TransactionResponse> listTransactions(
            UUID userId,
            TransactionType type,
            UUID categoryId,
            PaymentMethod paymentMethod,
            LocalDate fromDate,
            LocalDate toDate,
            int page,
            int size,
            String sortBy,
            String sortDir
    ) {
        userService.findActiveUserById(userId);

        if (fromDate != null && toDate != null && fromDate.isAfter(toDate)) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "INVALID_DATE_RANGE",
                    "Start date cannot be after end date."
            );
        }

        int safePage = Math.max(0, page);
        int safeSize = size <= 0 ? DEFAULT_PAGE_SIZE : Math.min(size, MAX_PAGE_SIZE);
        Sort sort = buildSort(sortBy, sortDir);
        Pageable pageable = PageRequest.of(safePage, safeSize, sort);

        Specification<Transaction> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("userId"), userId));
            if (type != null) {
                predicates.add(cb.equal(root.get("type"), type));
            }
            if (categoryId != null) {
                predicates.add(cb.equal(root.get("categoryId"), categoryId));
            }
            if (paymentMethod != null) {
                predicates.add(cb.equal(root.get("paymentMethod"), paymentMethod));
            }
            if (fromDate != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("transactionDate"), fromDate));
            }
            if (toDate != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("transactionDate"), toDate));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<Transaction> resultPage = transactionRepository.findAll(spec, pageable);
        Set<UUID> categoryIds = resultPage.getContent().stream()
                .map(Transaction::getCategoryId)
                .collect(Collectors.toSet());
        Map<UUID, String> categoryNames = categoryService.getCategoryNamesByIds(userId, categoryIds);
        LocalDate openingBalanceDate = financialProfileService.findOpeningBalanceDate(userId).orElse(null);

        List<TransactionResponse> items = resultPage.getContent().stream()
                .map(tx -> TransactionResponse.from(
                        tx,
                        categoryNames.getOrDefault(tx.getCategoryId(), "Uncategorized"),
                        openingBalanceDate
                ))
                .toList();

        return PagedResponse.from(resultPage, items);
    }

    @Transactional
    public TransactionResponse updateTransaction(
            UUID userId,
            UUID transactionId,
            UpdateTransactionRequest request
    ) {
        userService.findActiveUserById(userId);
        Transaction transaction = transactionRepository.findByIdAndUserId(transactionId, userId)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "TRANSACTION_NOT_FOUND",
                        "Transaction was not found."
                ));

        TransactionType effectiveType = request.type() != null ? request.type() : transaction.getType();
        UUID effectiveCategoryId = request.categoryId() != null
                ? request.categoryId()
                : transaction.getCategoryId();

        Category validatedCategory = categoryService.requireAccessibleCategoryForType(
                userId,
                effectiveCategoryId,
                effectiveType
        );

        transaction.setType(effectiveType);
        transaction.setCategoryId(validatedCategory.getId());

        if (request.amount() != null) {
            transaction.setAmount(request.amount());
        }
        if (request.description() != null) {
            String trimmedDescription = request.description().trim();
            if (trimmedDescription.isEmpty()) {
                throw new ApiException(
                        HttpStatus.BAD_REQUEST,
                        "VALIDATION_ERROR",
                        "Description cannot be blank."
                );
            }
            transaction.setDescription(trimmedDescription);
        }
        if (request.paymentMethod() != null) {
            transaction.setPaymentMethod(request.paymentMethod());
        }
        if (request.merchantOrPayee() != null) {
            transaction.setMerchantOrPayee(request.merchantOrPayee());
        }
        if (request.transactionDate() != null) {
            transaction.setTransactionDate(request.transactionDate());
        }
        if (request.notes() != null) {
            transaction.setNotes(request.notes());
        }

        Transaction saved = transactionRepository.saveAndFlush(transaction);
        LocalDate openingBalanceDate = financialProfileService.findOpeningBalanceDate(userId).orElse(null);
        return TransactionResponse.from(saved, validatedCategory.getName(), openingBalanceDate);
    }

    @Transactional
    public void deleteTransaction(UUID userId, UUID transactionId) {
        userService.findActiveUserById(userId);
        Transaction transaction = transactionRepository.findByIdAndUserId(transactionId, userId)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "TRANSACTION_NOT_FOUND",
                        "Transaction was not found."
                ));
        transactionRepository.delete(transaction);
        transactionRepository.flush();
    }

    private Sort buildSort(String sortBy, String sortDir) {
        Sort.Direction direction = "asc".equalsIgnoreCase(sortDir)
                ? Sort.Direction.ASC
                : Sort.Direction.DESC;
        String field = switch (sortBy == null ? "transactionDate" : sortBy) {
            case "amount" -> "amount";
            case "createdAt" -> "createdAt";
            case "description" -> "description";
            case "transactionDate" -> "transactionDate";
            default -> throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "INVALID_SORT_FIELD",
                    "Supported sort fields are transactionDate, amount, createdAt, and description."
            );
        };
        if ("transactionDate".equals(field)) {
            return Sort.by(direction, "transactionDate").and(Sort.by(direction, "createdAt"));
        }
        return Sort.by(direction, field).and(Sort.by(Sort.Direction.DESC, "createdAt"));
    }
}
