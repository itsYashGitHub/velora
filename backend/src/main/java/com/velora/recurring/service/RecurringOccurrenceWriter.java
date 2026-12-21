package com.velora.recurring.service;

import com.velora.category.entity.TransactionType;
import com.velora.recurring.entity.RecurringOccurrence;
import com.velora.recurring.entity.RecurringSourceType;
import com.velora.recurring.repository.RecurringOccurrenceRepository;
import com.velora.transaction.entity.PaymentMethod;
import com.velora.transaction.entity.Transaction;
import com.velora.transaction.repository.TransactionRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Persists a single recurring occurrence and its linked transaction in an isolated transaction.
 * If another thread/instance already inserted the same (source_type, schedule_id, occurrence_date),
 * the unique constraint triggers DataIntegrityViolationException and only this inner transaction rolls back.
 */
@Component
public class RecurringOccurrenceWriter {

    private final RecurringOccurrenceRepository occurrenceRepository;
    private final TransactionRepository transactionRepository;

    public RecurringOccurrenceWriter(
            RecurringOccurrenceRepository occurrenceRepository,
            TransactionRepository transactionRepository
    ) {
        this.occurrenceRepository = occurrenceRepository;
        this.transactionRepository = transactionRepository;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean createOccurrenceAndTransaction(
            UUID userId,
            RecurringSourceType sourceType,
            UUID scheduleId,
            LocalDate occurrenceDate,
            TransactionType txType,
            BigDecimal amount,
            String description,
            UUID categoryId,
            PaymentMethod paymentMethod,
            String merchantOrPayee,
            String notes
    ) {
        if (occurrenceRepository.existsBySourceTypeAndScheduleIdAndOccurrenceDate(
                sourceType, scheduleId, occurrenceDate)) {
            return false;
        }

        RecurringOccurrence occurrence;
        try {
            occurrence = occurrenceRepository.saveAndFlush(
                    new RecurringOccurrence(userId, sourceType, scheduleId, occurrenceDate)
            );
        } catch (DataIntegrityViolationException ex) {
            return false;
        }

        Transaction tx = Transaction.generatedFromRecurring(
                userId,
                txType,
                amount,
                description,
                categoryId,
                paymentMethod,
                merchantOrPayee,
                occurrenceDate,
                notes,
                sourceType.name(),
                scheduleId,
                occurrence.getId()
        );
        Transaction savedTx = transactionRepository.saveAndFlush(tx);
        occurrence.setGeneratedTransactionId(savedTx.getId());
        occurrenceRepository.saveAndFlush(occurrence);
        return true;
    }
}
