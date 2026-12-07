package edu.klu.wellbeing360.service;

import edu.klu.wellbeing360.domain.ActivitySession;
import edu.klu.wellbeing360.domain.Registration;
import edu.klu.wellbeing360.domain.RegistrationStatus;
import edu.klu.wellbeing360.domain.User;
import edu.klu.wellbeing360.repository.ActivitySessionRepository;
import edu.klu.wellbeing360.repository.RegistrationRepository;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class RegistrationService {
    private final ActivitySessionRepository sessions;
    private final RegistrationRepository registrations;
    private final IdGenerator ids;

    public RegistrationService(ActivitySessionRepository sessions, RegistrationRepository registrations, IdGenerator ids) {
        this.sessions = sessions;
        this.registrations = registrations;
        this.ids = ids;
    }

    @Transactional
    public Registration register(User user, String sessionId) {
        ActivitySession session = lockSession(sessionId);
        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC);
        Registration existing = registrations.findByUserIdAndActivitySessionId(user.getId(), sessionId).orElse(null);
        if (existing != null && existing.getStatus() != RegistrationStatus.CANCELLED) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "You already have an active registration for this session.");
        }

        long registered = registrations.countByActivitySessionIdAndStatus(sessionId, RegistrationStatus.REGISTERED);
        RegistrationStatus status;
        Integer position = null;
        if (registered < session.getCapacity()) {
            status = RegistrationStatus.REGISTERED;
        } else {
            List<Registration> queue = registrations.findWaitlisted(sessionId, RegistrationStatus.WAITLISTED);
            position = queue.stream().map(Registration::getWaitlistPosition)
                    .filter(value -> value != null).mapToInt(Integer::intValue).max().orElse(0) + 1;
            status = RegistrationStatus.WAITLISTED;
        }

        Registration registration;
        if (existing == null) {
            registration = new Registration(ids.cuid(), user.getId(), sessionId, status, position, now);
        } else {
            existing.setStatus(status);
            existing.setWaitlistPosition(position);
            existing.setRegisteredAt(now);
            existing.setUpdatedAt(now);
            registration = existing;
        }
        return registrations.saveAndFlush(registration);
    }

    @Transactional
    public void cancel(User user, String sessionId) {
        lockSession(sessionId);
        Registration registration = registrations.findByUserIdAndActivitySessionId(user.getId(), sessionId)
                .filter(row -> row.getStatus() != RegistrationStatus.CANCELLED)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Active registration not found."));
        RegistrationStatus previousStatus = registration.getStatus();
        registration.setStatus(RegistrationStatus.CANCELLED);
        registration.setWaitlistPosition(null);
        registration.setUpdatedAt(LocalDateTime.now(ZoneOffset.UTC));
        registrations.saveAndFlush(registration);

        List<Registration> queue = registrations.findWaitlisted(sessionId, RegistrationStatus.WAITLISTED);
        if (previousStatus == RegistrationStatus.REGISTERED && !queue.isEmpty()) {
            Registration promoted = queue.removeFirst();
            promoted.setStatus(RegistrationStatus.REGISTERED);
            promoted.setWaitlistPosition(null);
            promoted.setUpdatedAt(LocalDateTime.now(ZoneOffset.UTC));
            registrations.saveAndFlush(promoted);
        }
        compactWaitlist(queue);
    }

    @Transactional
    public void cancelByRegistrationId(User user, String registrationId) {
        Registration registration = registrations.findById(registrationId)
                .filter(row -> row.getUserId().equals(user.getId()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Active registration not found."));
        cancel(user, registration.getActivitySessionId());
    }

    private ActivitySession lockSession(String sessionId) {
        return sessions.findByIdForUpdate(sessionId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Activity session not found."));
    }

    private void compactWaitlist(List<Registration> queue) {
        if (queue.isEmpty()) return;
        for (int i = 0; i < queue.size(); i++) {
            Registration item = queue.get(i);
            item.setWaitlistPosition(Integer.MIN_VALUE + i);
            item.setUpdatedAt(LocalDateTime.now(ZoneOffset.UTC));
        }
        registrations.saveAllAndFlush(queue);
        for (int i = 0; i < queue.size(); i++) {
            Registration item = queue.get(i);
            item.setWaitlistPosition(i + 1);
        }
        registrations.saveAllAndFlush(queue);
    }
}
