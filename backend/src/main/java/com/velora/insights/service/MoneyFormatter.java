package com.velora.insights.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Locale;
import java.util.Map;

/**
 * Pure BigDecimal string formatter for human-readable insight and notification copy.
 * Avoids IEEE-754 floating-point conversions entirely.
 */
public final class MoneyFormatter {

    private static final Map<String, String> SYMBOLS = Map.of(
            "INR", "₹",
            "USD", "$",
            "EUR", "€",
            "GBP", "£",
            "SGD", "S$",
            "AED", "AED ",
            "CAD", "C$",
            "AUD", "A$"
    );

    private MoneyFormatter() {
    }

    public static String format(BigDecimal amount, String currencyCode) {
        BigDecimal scaled = (amount == null ? BigDecimal.ZERO : amount)
                .setScale(2, RoundingMode.HALF_UP);
        boolean negative = scaled.signum() < 0;
        String plain = scaled.abs().toPlainString();
        int dot = plain.indexOf('.');
        String intPart = dot >= 0 ? plain.substring(0, dot) : plain;
        String fracPart = dot >= 0 ? plain.substring(dot + 1) : "00";

        String upper = currencyCode == null ? "INR" : currencyCode.trim().toUpperCase(Locale.ROOT);
        String prefix = SYMBOLS.getOrDefault(upper, upper + " ");
        String grouped = "INR".equals(upper) ? groupIndian(intPart) : groupStandard(intPart);
        String formatted = prefix + grouped + (fracPart.equals("00") ? "" : "." + fracPart);
        return negative ? "-" + formatted : formatted;
    }

    public static String formatPercent(BigDecimal percent) {
        BigDecimal scaled = (percent == null ? BigDecimal.ZERO : percent)
                .setScale(1, RoundingMode.HALF_UP)
                .stripTrailingZeros();
        return scaled.toPlainString() + "%";
    }

    private static String groupIndian(String digits) {
        if (digits.length() <= 3) {
            return digits;
        }
        String lastThree = digits.substring(digits.length() - 3);
        String rest = digits.substring(0, digits.length() - 3);
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < rest.length(); i++) {
            int remaining = rest.length() - i;
            if (i > 0 && remaining % 2 == 0) {
                sb.append(',');
            }
            sb.append(rest.charAt(i));
        }
        sb.append(',').append(lastThree);
        return sb.toString();
    }

    private static String groupStandard(String digits) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < digits.length(); i++) {
            int remaining = digits.length() - i;
            if (i > 0 && remaining % 3 == 0) {
                sb.append(',');
            }
            sb.append(digits.charAt(i));
        }
        return sb.toString();
    }
}
