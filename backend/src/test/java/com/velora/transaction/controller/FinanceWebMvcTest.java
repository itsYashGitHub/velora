package com.velora.transaction.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.velora.auth.config.JwtConfig;
import com.velora.category.controller.CategoryController;
import com.velora.category.entity.TransactionType;
import com.velora.category.service.CategoryService;
import com.velora.common.config.SecurityConfig;
import com.velora.common.exception.GlobalExceptionHandler;
import com.velora.insights.service.BudgetAlertService;
import com.velora.transaction.dto.BalanceSummaryResponse;
import com.velora.transaction.dto.TransactionResponse;
import com.velora.transaction.entity.PaymentMethod;
import com.velora.transaction.service.FinancialProfileService;
import com.velora.transaction.service.TransactionService;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(
        controllers = {
                FinancialProfileController.class,
                CategoryController.class,
                TransactionController.class
        },
        excludeAutoConfiguration = UserDetailsServiceAutoConfiguration.class
)
@Import({SecurityConfig.class, JwtConfig.class, GlobalExceptionHandler.class})
@TestPropertySource(properties = {
        "velora.security.jwt.secret=test-only-jwt-signing-secret-minimum-32-bytes-long",
        "velora.security.jwt.issuer=velora-api-test",
        "velora.security.refresh-cookie.secure=true",
        "velora.security.refresh-cookie.same-site=Lax"
})
class FinanceWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtEncoder jwtEncoder;

    @MockBean
    private FinancialProfileService financialProfileService;

    @MockBean
    private CategoryService categoryService;

    @MockBean
    private TransactionService transactionService;

    @MockBean
    private BudgetAlertService budgetAlertService;

    @Test
    void financialEndpointsRequireAuthentication() throws Exception {
        mockMvc.perform(get("/api/v1/financial-profile/balance"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("UNAUTHORIZED"));

        mockMvc.perform(get("/api/v1/categories"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/transactions"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void balanceSummarySerializesMoneyAsExactDecimalStrings() throws Exception {
        UUID userId = UUID.randomUUID();
        String token = mintJwt(userId);
        when(financialProfileService.getBalanceSummary(userId)).thenReturn(new BalanceSummaryResponse(
                true,
                new BigDecimal("20000.00"),
                LocalDate.of(2026, 12, 1),
                new BigDecimal("5000.00"),
                new BigDecimal("2000.00"),
                new BigDecimal("23000.00"),
                2L,
                "INR",
                BalanceSummaryResponse.DEFAULT_DISCLAIMER
        ));

        mockMvc.perform(get("/api/v1/financial-profile/balance")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.openingBalance").value("20000.00"))
                .andExpect(jsonPath("$.data.totalIncome").value("5000.00"))
                .andExpect(jsonPath("$.data.totalExpenses").value("2000.00"))
                .andExpect(jsonPath("$.data.trackedBalance").value("23000.00"));
    }

    @Test
    void createTransactionRejectsInvalidAmountTypeAndPaymentMethod() throws Exception {
        String token = mintJwt(UUID.randomUUID());

        mockMvc.perform(post("/api/v1/transactions")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "type": "EXPENSE",
                                  "amount": 0,
                                  "description": "",
                                  "categoryId": "20000000-0000-4000-8000-000000000001",
                                  "paymentMethod": "UPI",
                                  "transactionDate": "2026-12-05"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.error.details.amount").exists())
                .andExpect(jsonPath("$.error.details.description").exists());

        mockMvc.perform(post("/api/v1/transactions")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "type": "TRANSFER",
                                  "amount": "100.00",
                                  "description": "Invalid type",
                                  "categoryId": "20000000-0000-4000-8000-000000000001",
                                  "paymentMethod": "UPI",
                                  "transactionDate": "2026-12-05"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("MALFORMED_REQUEST"));

        mockMvc.perform(post("/api/v1/transactions")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "type": "EXPENSE",
                                  "amount": "100.00",
                                  "description": "Invalid method",
                                  "categoryId": "20000000-0000-4000-8000-000000000001",
                                  "paymentMethod": "CRYPTO",
                                  "transactionDate": "2026-12-05"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("MALFORMED_REQUEST"));
    }

    @Test
    void createTransactionReturnsCreatedPayloadWithStringAmount() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID categoryId = UUID.fromString("20000000-0000-4000-8000-000000000001");
        UUID txId = UUID.randomUUID();
        String token = mintJwt(userId);

        when(transactionService.createTransaction(eq(userId), any())).thenReturn(new TransactionResponse(
                txId,
                TransactionType.EXPENSE,
                new BigDecimal("450.75"),
                "Lunch",
                categoryId,
                "Food & Dining",
                PaymentMethod.UPI,
                "Cafe",
                LocalDate.of(2026, 12, 10),
                null,
                true,
                false,
                null,
                null,
                Instant.now(),
                Instant.now()
        ));

        mockMvc.perform(post("/api/v1/transactions")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "type": "EXPENSE",
                                  "amount": "450.75",
                                  "description": "Lunch",
                                  "categoryId": "20000000-0000-4000-8000-000000000001",
                                  "paymentMethod": "UPI",
                                  "merchantOrPayee": "Cafe",
                                  "transactionDate": "2026-12-10"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.id").value(txId.toString()))
                .andExpect(jsonPath("$.data.amount").value("450.75"))
                .andExpect(jsonPath("$.data.categoryName").value("Food & Dining"))
                .andExpect(jsonPath("$.data.includedInBalance").value(true));
    }

    private String mintJwt(UUID userId) {
        Instant now = Instant.now();
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("velora-api-test")
                .issuedAt(now)
                .expiresAt(now.plusSeconds(900))
                .subject(userId.toString())
                .claim("email", "user@example.com")
                .build();
        return jwtEncoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    }
}
