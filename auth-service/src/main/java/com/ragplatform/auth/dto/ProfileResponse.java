package com.ragplatform.auth.dto;

import lombok.*;
import java.time.OffsetDateTime;
import java.util.UUID;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class ProfileResponse {
    private UUID id;
    private String email;
    private String name;
    private String role;
    private boolean emailVerified;
    private OffsetDateTime createdAt;
}
