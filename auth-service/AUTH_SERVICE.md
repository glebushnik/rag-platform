# auth-service — полное описание

Spring Boot-сервис аутентификации и управления пользователями.
Порт: **8080**. Единственный Java-сервис в платформе.

Требования для локальной сборки: Java 21 и Maven 3.9+. Проверка: `mvn test`.

---

## Структура файлов

```
auth-service/src/main/java/com/ragplatform/auth/
├── AuthServiceApplication.java
├── config/
│   ├── JwtConfig.java
│   └── SecurityConfig.java
├── controller/
│   └── AuthController.java
├── service/
│   ├── AuthService.java
│   └── JwtService.java
├── entity/
│   ├── User.java
│   └── RefreshToken.java
├── repository/
│   ├── UserRepository.java
│   └── RefreshTokenRepository.java
├── dto/
│   ├── RegisterRequest.java
│   ├── LoginRequest.java
│   ├── AuthResponse.java
│   ├── UserDto.java
│   ├── ProfileResponse.java
│   ├── UpdateProfileRequest.java
│   └── ChangePasswordRequest.java
└── exception/
    └── GlobalExceptionHandler.java
```

---

## Конфигурация

### application.yml

```yaml
server:
  port: 8080

spring:
  datasource:
    url: ${SPRING_DATASOURCE_URL:jdbc:postgresql://localhost:5432/ragplatform}
    username: ${SPRING_DATASOURCE_USERNAME:raguser}
    password: ${SPRING_DATASOURCE_PASSWORD:ragpass}
    driver-class-name: org.postgresql.Driver
  jpa:
    hibernate:
      ddl-auto: none        # схему НЕ создаёт сам — берёт из db/migrations/
    show-sql: false
    properties:
      hibernate:
        dialect: org.hibernate.dialect.PostgreSQLDialect

jwt:
  secret: ${JWT_SECRET}
  expiration: ${JWT_EXPIRATION:86400000}         # 24 часа в мс
  refresh-expiration: ${JWT_REFRESH_EXPIRATION:604800000}  # 7 дней в мс
```

`ddl-auto: none` означает, что Hibernate не трогает схему БД.
Все таблицы создаются миграциями из `db/migrations/001_init.sql`.

### JwtConfig.java

`@ConfigurationProperties(prefix = "jwt")` — Spring читает `jwt.*` из `application.yml`
и заполняет поля `secret`, `expiration`, `refreshExpiration`.
Используется как dependency в `JwtService`.

### SecurityConfig.java — ключевые решения

```java
.csrf(AbstractHttpConfigurer::disable)
.sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
.authorizeHttpRequests(auth -> auth.anyRequest().permitAll())
```

- **CSRF отключён** — API без браузерных сессий, CSRF неприменим.
- **STATELESS** — сервис не хранит сессии на стороне сервера.
- **permitAll()** — Spring Security пропускает все запросы без фильтрации.
  Авторизацию по JWT делает не auth-service, а **gateway** (Python).

Здесь же объявлен бин `PasswordEncoder`:

```java
@Bean
public PasswordEncoder passwordEncoder() {
    return new BCryptPasswordEncoder();
}
```

Этот бин Spring автоматически инжектирует в `AuthService`
через `@RequiredArgsConstructor` (Lombok генерирует конструктор по всем `final`-полям).

---

## Хеширование пароля

### Где и когда хешируется

**При регистрации** — `AuthService.java:31`:
```java
User user = User.builder()
    .email(req.getEmail())
    .passwordHash(passwordEncoder.encode(req.getPassword()))  // ← здесь
    .name(req.getName())
    .build();
```

`passwordEncoder.encode()` — метод интерфейса `PasswordEncoder`,
реализация — `BCryptPasswordEncoder`.
BCrypt генерирует случайную соль (16 байт) и встраивает её в итоговый хеш.
В БД сохраняется строка вида: `$2a$10$salt22chars...hash31chars`.

**При входе** — `AuthService.java:41`:
```java
if (!passwordEncoder.matches(req.getPassword(), user.getPasswordHash()))
    throw new IllegalArgumentException("Invalid credentials");
```

`matches()` извлекает соль из хранимого хеша, хеширует введённый пароль
с той же солью и сравнивает. Открытый пароль нигде не сохраняется и не логируется.

**При смене пароля** — `AuthService.java:112`:
```java
if (!passwordEncoder.matches(req.getCurrentPassword(), user.getPasswordHash()))
    throw new IllegalArgumentException("Current password is incorrect");
user.setPasswordHash(passwordEncoder.encode(req.getNewPassword()));  // ← хешируется новый
```

Сначала проверяется старый пароль, затем хешируется и сохраняется новый.

### Почему BCrypt

- Намеренно медленный алгоритм (cost factor по умолчанию = 10, ~100 мс на хеш).
- Встроенная уникальная соль на каждый пароль — защита от rainbow tables.
- Стандарт де-факто в Spring Security.

---

## JPA-сущности

### User.java → таблица `users`

```java
@Entity @Table(name = "users")
public class User {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(unique = true, nullable = false)
    private String email;

    @Column(name = "password_hash", nullable = false)
    private String passwordHash;

    private String name;

    @Builder.Default
    private String role = "USER";         // "USER" | "ADMIN"

    @Builder.Default
    @Column(name = "email_verified")
    private boolean emailVerified = false;

    @CreationTimestamp
    @Column(name = "created_at", updatable = false)
    private OffsetDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private OffsetDateTime updatedAt;
}
```

Аннотации Lombok: `@Data` (геттеры/сеттеры/equals/hashCode/toString),
`@Builder` (паттерн Builder), `@NoArgsConstructor @AllArgsConstructor`.

### RefreshToken.java → таблица `refresh_tokens`

```java
@Entity @Table(name = "refresh_tokens")
public class RefreshToken {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;                    // FK → users.id

    @Column(unique = true, nullable = false)
    private String token;                 // сырая строка JWT refresh token

    @Column(name = "expires_at", nullable = false)
    private OffsetDateTime expiresAt;

    @CreationTimestamp
    @Column(name = "created_at", updatable = false)
    private OffsetDateTime createdAt;
}
```

`FetchType.LAZY` — `user` не загружается из БД пока явно не обратиться к полю.

---

## Репозитории

### UserRepository.java

```java
public interface UserRepository extends JpaRepository<User, UUID> {
    Optional<User> findByEmail(String email);
    boolean existsByEmail(String email);
}
```

Spring Data JPA генерирует реализацию автоматически по имени метода:
- `findByEmail` → `SELECT * FROM users WHERE email = ?`
- `existsByEmail` → `SELECT COUNT(*) > 0 FROM users WHERE email = ?`

`JpaRepository<User, UUID>` даёт `findById`, `save`, `delete`, `findAll` и др.

### RefreshTokenRepository.java

```java
public interface RefreshTokenRepository extends JpaRepository<RefreshToken, UUID> {
    Optional<RefreshToken> findByToken(String token);
    void deleteByUserId(UUID userId);
}
```

`deleteByUserId` → `DELETE FROM refresh_tokens WHERE user_id = ?`
Используется при логине (удалить старые токены) и логауте.

---

## DTO

### RegisterRequest.java — тело POST /api/auth/register

```java
public class RegisterRequest {
    @NotBlank @Email
    private String email;           // обязателен, должен быть email

    @NotBlank @Size(min = 6)
    private String password;        // обязателен, минимум 6 символов

    private String name;            // необязателен
}
```

Аннотации Bean Validation (`jakarta.validation`) — Spring вызывает
валидацию автоматически при `@Valid` в контроллере.
При нарушении бросается `MethodArgumentNotValidException` → 400.

### LoginRequest.java — тело POST /api/auth/login

```java
public class LoginRequest {
    @NotBlank private String email;
    @NotBlank private String password;
}
```

### AuthResponse.java — ответ /register и /login

```java
public class AuthResponse {
    private String accessToken;
    private String refreshToken;
    @Builder.Default
    private String tokenType = "Bearer";
    private UserDto user;
}
```

### UserDto.java — вложен в AuthResponse и ответ /validate

```java
public class UserDto {
    private UUID id;
    private String email;
    private String name;
    private String role;
}
```

### ProfileResponse.java — ответ GET /api/auth/profile

```java
public class ProfileResponse {
    private UUID id;
    private String email;
    private String name;
    private String role;
    private boolean emailVerified;
    private OffsetDateTime createdAt;
}
```

---

## Сервисный слой — AuthService.java

Все публичные методы помечены `@Transactional` — Spring оборачивает их
в транзакцию PostgreSQL. При исключении — автоматический rollback.

### register(RegisterRequest req)

```
1. userRepository.existsByEmail(req.email)
   → если true: throw IllegalArgumentException("Email already registered") → 400

2. User.builder()
       .email(req.email)
       .passwordHash(BCrypt.encode(req.password))   ← хеширование
       .name(req.name)
       .build()

3. userRepository.save(user)
   → INSERT INTO users (id, email, password_hash, name, role, ...) VALUES (...)

4. buildResponse(user) → возвращает AuthResponse с токенами
```

### login(LoginRequest req)

```
1. userRepository.findByEmail(req.email)
   → если пусто: throw IllegalArgumentException("Invalid credentials") → 400
   (одно и то же сообщение — не раскрываем существование email)

2. passwordEncoder.matches(req.password, user.passwordHash)
   → если false: throw IllegalArgumentException("Invalid credentials") → 400

3. refreshTokenRepository.deleteByUserId(user.id)
   → DELETE старые refresh-токены (один активный токен на пользователя)

4. buildResponse(user) → новые токены
```

### refresh(String rawToken)

```
1. refreshTokenRepository.findByToken(rawToken)
   → если пусто: throw IllegalArgumentException("Invalid refresh token") → 400

2. rt.expiresAt.isBefore(now())
   → если истёк: refreshTokenRepository.delete(rt) + throw → 400

3. refreshTokenRepository.delete(rt)
   ← Refresh Token Rotation: старый токен удаляется

4. buildResponse(rt.user) → новая пара токенов
```

Rotation важен: если refresh-токен украден и использован злоумышленником,
легитимный пользователь при следующем refresh получит 400 (токен уже удалён).

### logout(UUID userId)

```
refreshTokenRepository.deleteByUserId(userId)
→ DELETE FROM refresh_tokens WHERE user_id = ?
```

Access token при этом остаётся валидным до истечения (24 ч).
Полная инвалидация access token не реализована — это сознательный компромисс
(stateless JWT, нет blacklist).

Текущий контроллер получает `userId` как query-параметр и не сверяет его с
`X-User-Id`, который добавляет gateway. До production-развёртывания logout
нужно перевести на доверенный заголовок идентичности.

### validate(String token)

```
1. jwtService.validateToken(token) → Claims (или JwtException)
2. Извлекает sub (userId), email, role
3. Возвращает UserDto
```

Используется если нужно валидировать токен через HTTP-запрос к auth-service.
На практике gateway делает это сам локально (PyJWT).

### getProfile(UUID userId) / updateProfile() / changePassword()

CRUD профиля пользователя. `changePassword` проверяет старый пароль
перед сохранением нового хеша.

### buildResponse(User user) — приватный

```
1. access = JwtService.generateAccessToken(user)
2. refresh = JwtService.generateRefreshToken(user)
3. refreshTokenRepository.save(
       RefreshToken { user, token: refresh, expiresAt: now + 7 дней }
   )
4. return AuthResponse { accessToken: access, refreshToken: refresh,
                         tokenType: "Bearer", user: UserDto }
```

---

## JWT — JwtService.java

Библиотека: `io.jsonwebtoken:jjwt` (JJWT).
Алгоритм подписи: HMAC-SHA (HS256/384/512 — выбирается автоматически
по длине ключа). Ключ берётся из `JWT_SECRET`.

### Access token (24 ч)

Claims:
```json
{
  "sub": "uuid пользователя",
  "email": "user@example.com",
  "role": "USER",
  "iat": 1234567890,
  "exp": 1234567890 + 86400
}
```

### Refresh token (7 дней)

Claims:
```json
{
  "sub": "uuid пользователя",
  "jti": "random UUID",
  "iat": 1234567890,
  "exp": 1234567890 + 604800
}
```

`jti` — уникальный идентификатор токена. Email и role не включены —
refresh нужен только для идентификации пользователя при ротации.

### validateToken(String token)

```java
Jwts.parser()
    .verifyWith(signingKey())
    .build()
    .parseSignedClaims(token)
    .getPayload()
```

Если подпись неверна или токен истёк — бросает `JwtException`.
`GlobalExceptionHandler` поймает это как `Exception` → 500.
На практике токены валидирует gateway раньше, до обращения к auth-service.

---

## HTTP-эндпоинты — AuthController.java

Все маршруты под `@RequestMapping("/api/auth")`.

| Метод | Путь | Тело | Ответ | Описание |
|-------|------|------|-------|----------|
| POST | /register | `RegisterRequest` | `AuthResponse` | Регистрация |
| POST | /login | `LoginRequest` | `AuthResponse` | Вход |
| POST | /refresh | `{ refreshToken: "..." }` | `AuthResponse` | Обновление токенов |
| POST | /logout | `?userId=uuid` (query param) | `204` | Выход |
| GET | /validate | Header: `Authorization: Bearer <token>` | `UserDto` | Валидация токена |
| GET | /profile | Header: `X-User-Id: uuid` | `ProfileResponse` | Профиль |
| PUT | /profile | `UpdateProfileRequest` | `ProfileResponse` | Изменение профиля |
| POST | /change-password | `ChangePasswordRequest` | `{ status: "ok" }` | Смена пароля |
| GET | /health | — | `{ status: "UP" }` | Healthcheck |

`X-User-Id` в `/profile` и `/change-password` приходит от gateway,
который извлекает `sub` из JWT и передаёт как заголовок.

---

## Обработка ошибок — GlobalExceptionHandler.java

`@RestControllerAdvice` — Spring перехватывает исключения глобально
до отправки ответа клиенту.

```
IllegalArgumentException       → 400 { "error": "сообщение из исключения" }
MethodArgumentNotValidException → 400 { "error": "field: constraint message, ..." }
Exception (всё остальное)      → 500 { "error": "Internal server error" }
```

`MethodArgumentNotValidException` срабатывает при нарушении
`@NotBlank`, `@Email`, `@Size` в DTO, когда на параметр контроллера
стоит `@Valid`.

---

## Взаимодействие с остальной системой

```
Frontend
   │  POST /api/auth/login
   ▼
Gateway (:8000)
   │  маршрут /api/auth/* → PUBLIC (нет проверки JWT)
   │  proxy → http://auth-service:8080/api/auth/login
   ▼
auth-service (:8080)
   │  AuthController.login()
   │  → AuthService.login()
   │  → BCrypt.matches()
   │  → JwtService.generate*()
   │  → refreshTokenRepository.save()
   ▼
   ← { accessToken, refreshToken, user }

--- дальнейшие запросы ---

Frontend
   │  GET /api/courses  Authorization: Bearer <accessToken>
   ▼
Gateway
   │  jwt.decode(token, JWT_SECRET)   ← PyJWT, локально, БЕЗ запроса к auth-service
   │  → X-User-Id, X-User-Email, X-User-Role в заголовках downstream
   ▼
course-builder-service (:8005)
```

**Auth-service НЕ участвует в проверке каждого запроса.**
Gateway декодирует JWT самостоятельно, используя тот же `JWT_SECRET`.
Auth-service нужен только для: регистрации, входа, обновления токенов,
выхода, профиля.

---

## Ограничения текущей реализации

- **Access token нельзя инвалидировать** до истечения срока (нет blacklist).
  Logout удаляет только refresh token. Access живёт до 24 ч.

- **`email_verified`** есть в User-сущности и ProfileResponse,
  но auth-service не проверяет его при входе. Email-service поддерживает
  подтверждение и повторную отправку, однако регистрация пока не инициирует
  отправку письма автоматически.

- **Один refresh token на пользователя** — при новом логине старые удаляются.
  Одновременная сессия с нескольких устройств не поддерживается.

- **Logout доверяет query-параметру `userId`** и пока не сопоставляет его с
  аутентифицированным пользователем из gateway.
