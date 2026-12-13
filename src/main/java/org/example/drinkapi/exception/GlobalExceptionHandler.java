package org.example.drinkapi.exception;

import lombok.extern.slf4j.Slf4j;
import jakarta.persistence.PersistenceException;
import org.springframework.dao.DataAccessException;
import org.springframework.transaction.TransactionException;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.bind.MissingServletRequestParameterException;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.web.ErrorResponse;

import java.time.LocalDateTime;

@RestControllerAdvice
@Slf4j
public class GlobalExceptionHandler {

    // 400
    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public ErrorResponseDTO handleTypeMismatch(MethodArgumentTypeMismatchException e) {
        return new ErrorResponseDTO(
                LocalDateTime.now(),
                HttpStatus.BAD_REQUEST.value(),
                "Bad Request",
                "Invalid parameter value: " + e.getName()
        );
    }

    @ExceptionHandler(IllegalArgumentException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public ErrorResponseDTO handleIllegalArgument(IllegalArgumentException e) {
        return new ErrorResponseDTO(
                LocalDateTime.now(),
                HttpStatus.BAD_REQUEST.value(),
                "Bad Request",
                e.getMessage() != null ? e.getMessage() : "Invalid request argument."
        );
    }

    @ExceptionHandler(MissingServletRequestParameterException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public ErrorResponseDTO handleMissingParameter(MissingServletRequestParameterException e) {
        return new ErrorResponseDTO(
                LocalDateTime.now(),
                HttpStatus.BAD_REQUEST.value(),
                "Bad Request",
                "Missing required parameter: " + e.getParameterName()
        );
    }

    // 404
    @ExceptionHandler(DrinkNotFoundException.class)
    @ResponseStatus(HttpStatus.NOT_FOUND)
    public ErrorResponseDTO handleResourceNotFoundException(DrinkNotFoundException e) {
        return new ErrorResponseDTO(
                LocalDateTime.now(),
                HttpStatus.NOT_FOUND.value(),
                "Not Found",
                e.getMessage() != null ? e.getMessage() : "Resource not found."
        );
    }

    // 500
    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponseDTO> handleInternalServerError(Exception e) {
        HttpStatusCode status = HttpStatus.INTERNAL_SERVER_ERROR;
        HttpHeaders headers = new HttpHeaders();

        if (e instanceof ErrorResponse error) {
            status = error.getStatusCode();
            headers = error.getHeaders();
        }

        if (status.is5xxServerError()) {
            log.error("Server error", e);
        }

        HttpStatus knownStatus = HttpStatus.resolve(status.value());
        String title = knownStatus != null ? knownStatus.getReasonPhrase() : "HTTP Error";
        String message = status.is5xxServerError()
                ? "An unexpected error occurred."
                : "The request could not be processed.";

        return ResponseEntity.status(status)
                .headers(headers)
                .body(new ErrorResponseDTO(
                        LocalDateTime.now(),
                        status.value(),
                        title,
                        message
                ));
    }

    // 503
    @ExceptionHandler({
            DataAccessException.class,
            PersistenceException.class,
            TransactionException.class
    })
    @ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
    public ErrorResponseDTO handleDatabaseDown(Exception e) {
        log.error("Database connection or transaction error", e);
        return new ErrorResponseDTO(
                LocalDateTime.now(),
                HttpStatus.SERVICE_UNAVAILABLE.value(),
                "Service Unavailable",
                "Database is currently unavailable. Please try again later."
        );
    }
}
