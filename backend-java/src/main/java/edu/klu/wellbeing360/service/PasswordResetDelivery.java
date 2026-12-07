package edu.klu.wellbeing360.service;

public interface PasswordResetDelivery {
    boolean isConfigured();
    void sendResetLink(String email, String token);
}
