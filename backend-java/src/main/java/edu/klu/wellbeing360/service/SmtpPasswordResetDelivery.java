package edu.klu.wellbeing360.service;

import java.net.URI;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import org.springframework.web.util.UriComponentsBuilder;

@Component
public class SmtpPasswordResetDelivery implements PasswordResetDelivery {
    private final ObjectProvider<JavaMailSender> mailSenders;
    private final String resetUrl;
    private final String fromAddress;

    public SmtpPasswordResetDelivery(
            ObjectProvider<JavaMailSender> mailSenders,
            @Value("${wellbeing.password-reset-url:}") String resetUrl,
            @Value("${spring.mail.username:}") String fromAddress
    ) {
        this.mailSenders = mailSenders;
        this.resetUrl = resetUrl;
        this.fromAddress = fromAddress;
    }

    @Override
    public boolean isConfigured() {
        return mailSenders.getIfAvailable() != null
                && !resetUrl.isBlank()
                && !fromAddress.isBlank();
    }

    @Override
    public void sendResetLink(String email, String token) {
        JavaMailSender mailSender = mailSenders.getIfAvailable();
        if (mailSender == null || resetUrl.isBlank() || fromAddress.isBlank()) {
            throw new IllegalStateException("Password reset email delivery is not configured.");
        }
        URI link = UriComponentsBuilder.fromUriString(resetUrl)
                .queryParam("token", token)
                .build()
                .encode()
                .toUri();
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(fromAddress);
        message.setTo(email);
        message.setSubject("Reset your Wellbeing 360 password");
        message.setText("Use this one-time link to reset your password:\n\n" + link
                + "\n\nThis link expires in 30 minutes. If you did not request a reset, ignore this email.");
        mailSender.send(message);
    }
}
