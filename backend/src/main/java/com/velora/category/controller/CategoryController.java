package com.velora.category.controller;

import com.velora.category.dto.CategoryResponse;
import com.velora.category.dto.CreateCategoryRequest;
import com.velora.category.dto.UpdateCategoryRequest;
import com.velora.category.entity.TransactionType;
import com.velora.category.service.CategoryService;
import com.velora.common.api.ApiResponse;
import com.velora.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/categories")
@Tag(name = "Categories", description = "Shared default and user-defined transaction categories")
@SecurityRequirement(name = "bearerAuth")
public class CategoryController {

    private final CategoryService categoryService;

    public CategoryController(CategoryService categoryService) {
        this.categoryService = categoryService;
    }

    @GetMapping
    @Operation(summary = "List available income and/or expense categories")
    public ResponseEntity<ApiResponse<List<CategoryResponse>>> listCategories(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) TransactionType type,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        List<CategoryResponse> categories = categoryService.listCategories(userId, type);
        return ResponseEntity.ok(ApiResponse.ok(categories, request.getRequestURI()));
    }

    @PostMapping
    @Operation(summary = "Create a custom category")
    public ResponseEntity<ApiResponse<CategoryResponse>> createCategory(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody CreateCategoryRequest body,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        CategoryResponse created = categoryService.createCustomCategory(userId, body);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(created, request.getRequestURI()));
    }

    @PatchMapping("/{id}")
    @Operation(summary = "Rename a custom category owned by the authenticated user")
    public ResponseEntity<ApiResponse<CategoryResponse>> updateCategory(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            @Valid @RequestBody UpdateCategoryRequest body,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        CategoryResponse updated = categoryService.updateCustomCategory(userId, id, body);
        return ResponseEntity.ok(ApiResponse.ok(updated, request.getRequestURI()));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete an unused custom category owned by the authenticated user")
    public ResponseEntity<ApiResponse<Map<String, Boolean>>> deleteCategory(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        categoryService.deleteCustomCategory(userId, id);
        return ResponseEntity.ok(ApiResponse.ok(Map.of("deleted", true), request.getRequestURI()));
    }
}
