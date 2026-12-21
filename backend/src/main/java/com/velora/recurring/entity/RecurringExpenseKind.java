package com.velora.recurring.entity;

public enum RecurringExpenseKind {
    EMI,
    SUBSCRIPTION;

    public RecurringSourceType toSourceType() {
        return this == EMI ? RecurringSourceType.EMI : RecurringSourceType.SUBSCRIPTION;
    }
}
