const SCENARIOS = {
  te_decoding: {
    title: "Telugu • Akshara and vowel-sign decoding",
    accuracy: 62, fluency: 66, comprehension: 74, confidence: 91,
    skill: "telugu_decoding", audioQuality: "not_captured",
    summary: "The simulated pattern suggests a possible vowel-sign and word-decoding practice need.",
    evidence: {
      substitution: 2, omission: 1, selfCorrection: 1,
      pattern: "vowel_sign_decoding",
      note: "Synthetic scenario. No speech recognition or validated scoring was performed."
    },
    next: "Review the evidence and use an approved Telugu decoding activity if appropriate."
  },
  en_word: {
    title: "English • Word recognition",
    accuracy: 73, fluency: 67, comprehension: 78, confidence: 89,
    skill: "english_word_accuracy", audioQuality: "not_captured",
    summary: "The simulated pattern suggests a word-recognition practice need.",
    evidence: {
      substitution: 1, hesitation: 3, pattern: "word_recognition",
      note: "Synthetic scenario. No speech recognition or validated scoring was performed."
    },
    next: "Use a short accuracy-first word activity after teacher review."
  },
  te_fluency: {
    title: "Telugu • Connected-text fluency",
    accuracy: 86, fluency: 54, comprehension: 80, confidence: 88,
    skill: "telugu_fluency", audioQuality: "not_captured",
    summary: "Accuracy is stronger than the simulated fluency signal; practise phrasing before pace.",
    evidence: {
      pauseEvents: 5, selfCorrection: 2, pattern: "connected_text_fluency",
      note: "Synthetic scenario. Pace is not treated as the sole measure of reading."
    },
    next: "Practise phrase grouping with an approved passage. Do not reward speed over accuracy."
  },
  en_comprehension: {
    title: "English • Reading comprehension",
    accuracy: 89, fluency: 82, comprehension: 55, confidence: 87,
    skill: "english_comprehension", audioQuality: "not_captured",
    summary: "The simulated pattern suggests a meaning-making and retell check.",
    evidence: {
      comprehensionSignal: "below other dimensions",
      pattern: "meaning_retrieval",
      note: "Synthetic scenario. A comprehension prompt requires teacher-approved content."
    },
    next: "Use a short read-sequence-explain activity."
  },
  unclear_audio: {
    title: "Audio quality • Insufficient evidence",
    accuracy: null, fluency: null, comprehension: null, confidence: 38,
    skill: "audio_quality", audioQuality: "uncertain",
    summary: "The sample cannot support a fair reading decision. Do not score the learner.",
    evidence: {
      noise: "high", overlap: true, pattern: "insufficient_audio_evidence",
      note: "Synthetic scenario illustrating an abstention path."
    },
    next: "Retry in a quieter setting or use an approved alternative assessment pathway."
  },
  secure: {
    title: "Reading check • Secure pattern",
    accuracy: 91, fluency: 84, comprehension: 88, confidence: 94,
    skill: "secure_foundation", audioQuality: "not_captured",
    summary: "The simulated observations do not indicate an immediate practice recommendation.",
    evidence: {
      pattern: "no_priority_signal",
      note: "Synthetic scenario. Maintain periodic checks and teacher observation."
    },
    next: "Continue regular classroom reading and comprehension checks."
  }
};

export function cleanText(value, max = 180) {
  return String(value ?? "").trim().slice(0, max);
}

export function buildScenarioAssessment(input) {
  const learnerId = cleanText(input.learner_id, 80);
  const language = cleanText(input.language, 2);
  const scenarioKey = cleanText(input.scenario, 40);
  if (!learnerId) throw new Error("Choose a learner before running the demo.");
  if (!["te", "en"].includes(language)) throw new Error("Choose Telugu or English.");
  if (!Object.prototype.hasOwnProperty.call(SCENARIOS, scenarioKey)) {
    throw new Error("Choose a supported demo scenario.");
  }

  const scenario = SCENARIOS[scenarioKey];
  const isTeluguScenario = scenarioKey.startsWith("te_");
  const isEnglishScenario = scenarioKey.startsWith("en_");
  if (isTeluguScenario && language !== "te") throw new Error("This scenario belongs to the Telugu assessment pack.");
  if (isEnglishScenario && language !== "en") throw new Error("This scenario belongs to the English assessment pack.");

  const uncertain = scenario.confidence < 60;
  const id = crypto.randomUUID();
  const decisionId = crypto.randomUUID();
  const decisionCode = uncertain ? "insufficient_evidence" : scenarioKey === "secure" ? "no_action" : "recommend_practice";

  return {
    assessment: {
      id, learner_id: learnerId, language,
      task_label: scenario.title,
      rubric_version: "demo-rubric-0.1",
      assessment_mode: "scenario_simulation",
      assessment_status: uncertain ? "review_required" : "completed",
      accuracy_score: scenario.accuracy,
      fluency_score: scenario.fluency,
      comprehension_score: scenario.comprehension,
      confidence: scenario.confidence,
      audio_quality: scenario.audioQuality,
      evidence: {
        ...scenario.evidence,
        simulation: true,
        disclaimer: "Illustrative rule-based scenario only. No recording, ASR, or validated reading score was produced."
      }
    },
    decision: {
      id: decisionId,
      assessment_id: id,
      decision_code: decisionCode,
      summary: scenario.summary,
      target_skill: scenario.skill,
      confidence: scenario.confidence,
      rationale: {
        observed_dimensions: {
          accuracy: scenario.accuracy,
          fluency: scenario.fluency,
          comprehension: scenario.comprehension
        },
        recommended_next_step: scenario.next,
        human_review_required: uncertain || scenarioKey !== "secure",
        engine_type: "deterministic_demo_rules",
        engine_version: "rules-demo-0.1"
      },
      review_state: uncertain || scenarioKey !== "secure" ? "pending" : "not_required"
    }
  };
}

export const scenarioCatalog = Object.entries(SCENARIOS).map(([key, value]) => ({
  key, title: value.title, skill: value.skill,
  availableLanguage: key.startsWith("te_") ? "te" : key.startsWith("en_") ? "en" : "both"
}));