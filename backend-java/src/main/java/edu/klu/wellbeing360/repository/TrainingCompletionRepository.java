package edu.klu.wellbeing360.repository;

import edu.klu.wellbeing360.domain.TrainingCompletion;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TrainingCompletionRepository extends JpaRepository<TrainingCompletion, String> {
    List<TrainingCompletion> findAllByUserIdOrderByCompletedAtDesc(String userId);
}
