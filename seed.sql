INSERT INTO schools (id, name, district, mandal, school_type)
VALUES ('school-demo-01', 'AKSHARA Demonstration Government School', 'Hyderabad', 'Serilingampally', 'Government')
ON CONFLICT (id) DO NOTHING;

INSERT INTO learners (id, school_id, learner_code, display_label, grade, section) VALUES
('lrn-001','school-demo-01','AK-001','Learner 01','2','A'),
('lrn-002','school-demo-01','AK-002','Learner 02','2','A'),
('lrn-003','school-demo-01','AK-003','Learner 03','3','A'),
('lrn-004','school-demo-01','AK-004','Learner 04','3','A'),
('lrn-005','school-demo-01','AK-005','Learner 05','3','B'),
('lrn-006','school-demo-01','AK-006','Learner 06','4','A'),
('lrn-007','school-demo-01','AK-007','Learner 07','4','A'),
('lrn-008','school-demo-01','AK-008','Learner 08','5','A')
ON CONFLICT (id) DO NOTHING;

INSERT INTO content_items (id,title,language,skill_code,skill_label,grade_from,grade_to,duration_minutes,resource_type,approval_status,version,description,source_label) VALUES
('cnt-te-decode-01','Guninthalu reading practice','te','telugu_decoding','Guninthalu and vowel-sign decoding',2,3,8,'micro_lesson','approved','1.0','Teacher-led recognition and decoding practice using approved word cards.','Illustrative SCERT-aligned mapping — approval required'),
('cnt-te-accuracy-01','Akshara-to-word accuracy','te','telugu_word_accuracy','Word reading accuracy',2,4,10,'practice_card','approved','1.0','Short word set with teacher observation and repeat reading.','Illustrative teacher resource'),
('cnt-te-fluency-01','Connected-text phrasing','te','telugu_fluency','Connected-text fluency',3,5,10,'micro_lesson','approved','1.0','Phrase-group reading with accuracy before pace.','Illustrative teacher resource'),
('cnt-te-comp-01','Read and retell','te','telugu_comprehension','Reading comprehension',2,5,8,'comprehension_card','approved','1.0','Short passage followed by oral retell and meaning questions.','Illustrative teacher resource'),
('cnt-en-decode-01','Sound-to-word decoding','en','english_decoding','Grapheme-to-phoneme decoding',2,3,8,'micro_lesson','approved','1.0','Teacher-led phoneme and word decoding practice.','Illustrative curriculum mapping — approval required'),
('cnt-en-accuracy-01','High-frequency word reading','en','english_word_accuracy','Word reading accuracy',2,4,8,'practice_card','approved','1.0','Short approved word set with accuracy checks.','Illustrative teacher resource'),
('cnt-en-fluency-01','Phrase reading practice','en','english_fluency','Connected-text fluency',3,5,10,'micro_lesson','approved','1.0','Supported phrase reading with accuracy and expression.','Illustrative teacher resource'),
('cnt-en-comp-01','Read, sequence, explain','en','english_comprehension','Reading comprehension',2,5,8,'comprehension_card','approved','1.0','Sequence events and explain the passage in the learner’s own words.','Illustrative teacher resource')
ON CONFLICT (id) DO NOTHING;

INSERT INTO assessments (id,learner_id,language,task_label,assessment_mode,assessment_status,accuracy_score,fluency_score,comprehension_score,overall_indicator,confidence,audio_quality,evidence,assessed_at) VALUES
('asm-001','lrn-001','te','Short word set • Telugu','simulated','completed',62,58,70,63,86,'simulated','{"substitution":2,"omission":1,"self_correction":1,"pattern":"vowel_sign_decoding","note":"Synthetic scenario"}',NOW() - INTERVAL '5 days'),
('asm-002','lrn-002','en','Familiar words • English','simulated','completed',78,65,72,73,90,'simulated','{"substitution":1,"hesitation":2,"pattern":"word_recognition","note":"Synthetic scenario"}',NOW() - INTERVAL '4 days'),
('asm-003','lrn-003','te','Connected passage • Telugu','simulated','completed',84,52,76,71,88,'simulated','{"pause_events":4,"self_correction":2,"pattern":"connected_text_fluency","note":"Synthetic scenario"}',NOW() - INTERVAL '3 days'),
('asm-004','lrn-004','en','Short passage • English','simulated','completed',88,82,54,75,87,'simulated','{"comprehension_items_correct":2,"pattern":"meaning_retrieval","note":"Synthetic scenario"}',NOW() - INTERVAL '2 days'),
('asm-005','lrn-005','te','Audio review task • Telugu','simulated','review_required',NULL,NULL,NULL,NULL,42,'uncertain','{"noise":"high","overlap":true,"pattern":"insufficient_audio_evidence","note":"Synthetic scenario"}',NOW() - INTERVAL '1 day'),
('asm-006','lrn-006','en','Word set • English','simulated','completed',92,88,86,89,94,'simulated','{"pattern":"secure_foundation","note":"Synthetic scenario"}',NOW() - INTERVAL '1 day'),
('asm-007','lrn-007','te','Short passage • Telugu','simulated','completed',69,74,60,68,79,'simulated','{"substitution":1,"comprehension_items_correct":2,"pattern":"accuracy_and_comprehension","note":"Synthetic scenario"}',NOW() - INTERVAL '12 hours'),
('asm-008','lrn-008','en','Short passage • English','simulated','completed',74,70,68,71,82,'simulated','{"hesitation":3,"pattern":"decoding_fluency","note":"Synthetic scenario"}',NOW() - INTERVAL '6 hours')
ON CONFLICT (id) DO NOTHING;

INSERT INTO decisions (id,assessment_id,decision_code,summary,target_skill,rationale,confidence,engine_version,review_state) VALUES
('dec-001','asm-001','recommend_practice','Observed difficulty is concentrated in Telugu vowel-sign decoding.','telugu_decoding','{"evidence":["2 substitutions","1 omission"],"next_step":"Use the approved Guninthalu reading activity."}',86,'rules-demo-0.1','pending'),
('dec-002','asm-002','recommend_practice','Word recognition is comparatively less secure than comprehension.','english_word_accuracy','{"evidence":["1 substitution","2 hesitations"],"next_step":"Use the approved high-frequency word activity."}',90,'rules-demo-0.1','pending'),
('dec-003','asm-003','recommend_practice','Accuracy is stronger than connected-text fluency; practise phrasing before increasing pace.','telugu_fluency','{"evidence":["4 pause events","2 self-corrections"],"next_step":"Use phrase-group reading."}',88,'rules-demo-0.1','pending'),
('dec-004','asm-004','recommend_practice','Decoding is stronger than comprehension; use retell and sequencing tasks.','english_comprehension','{"evidence":["Comprehension signal below other dimensions"],"next_step":"Use read-sequence-explain."}',87,'rules-demo-0.1','pending'),
('dec-005','asm-005','insufficient_evidence','Audio quality is insufficient for a fair reading decision.','audio_quality','{"evidence":["High background noise","Speaker overlap"],"next_step":"Retry in a quieter setting or use an approved alternative pathway."}',42,'rules-demo-0.1','pending'),
('dec-006','asm-007','recommend_practice','Accuracy and comprehension need a short targeted review.','telugu_word_accuracy','{"evidence":["Accuracy below the demo threshold"],"next_step":"Use word accuracy and retell activities."}',79,'rules-demo-0.1','pending'),
('dec-007','asm-008','recommend_practice','Review decoding and connected-text fluency together.','english_decoding','{"evidence":["Hesitation events"],"next_step":"Use sound-to-word decoding."}',82,'rules-demo-0.1','pending')
ON CONFLICT (id) DO NOTHING;

INSERT INTO interventions (id,learner_id,assessment_id,decision_id,content_item_id,target_skill,title,rationale,duration_minutes,assigned_to,status,due_date) VALUES
('int-001','lrn-001','asm-001','dec-001','cnt-te-decode-01','telugu_decoding','Guninthalu and vowel-sign decoding','Two substitutions and one omission were observed in the simulated task. Teacher review is required before delivery.',8,'Class teacher','approved',CURRENT_DATE + 1),
('int-002','lrn-002','asm-002','dec-002','cnt-en-accuracy-01','english_word_accuracy','High-frequency word reading','Practice word recognition with accuracy-first feedback.',8,'Class teacher','assigned',CURRENT_DATE + 2),
('int-003','lrn-003','asm-003','dec-003','cnt-te-fluency-01','telugu_fluency','Connected-text phrasing','Support phrase grouping; do not reward speed at the expense of accuracy.',10,'Class teacher','in_progress',CURRENT_DATE + 1),
('int-004','lrn-004','asm-004','dec-004','cnt-en-comp-01','english_comprehension','Read, sequence, explain','Check meaning with sequencing and oral explanation.',8,'Class teacher','completed',CURRENT_DATE - 1),
('int-005','lrn-007','asm-007','dec-006','cnt-te-accuracy-01','telugu_word_accuracy','Akshara-to-word accuracy','Short accuracy practice followed by a meaning check.',10,'Class teacher','proposed',CURRENT_DATE + 3)
ON CONFLICT (id) DO NOTHING;

INSERT INTO practice_events (id,intervention_id,learner_id,event_status,minutes_spent,teacher_observation) VALUES
('pr-001','int-003','lrn-003','partial',6,'Learner completed the first phrase set. Synthetic sample.'),
('pr-002','int-004','lrn-004','completed',8,'Learner completed sequencing and retell. Synthetic sample.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO devices (id,school_id,label,device_type,status,battery_percent,free_storage_mb,app_version,last_sync_at) VALUES
('dev-01','school-demo-01','Shared Tablet 01','Android tablet','online',82,3200,'0.1.0-demo',NOW() - INTERVAL '8 minutes'),
('dev-02','school-demo-01','Shared Tablet 02','Android tablet','attention',24,430,'0.1.0-demo',NOW() - INTERVAL '42 minutes'),
('dev-03','school-demo-01','Teacher Phone 01','Android phone','online',76,1900,'0.1.0-demo',NOW() - INTERVAL '12 minutes'),
('dev-04','school-demo-01','Shared Tablet 03','Android tablet','offline',0,0,'0.1.0-demo',NOW() - INTERVAL '1 day')
ON CONFLICT (id) DO NOTHING;

INSERT INTO sync_jobs (id,device_id,status,queued_events,attempts,last_error) VALUES
('sync-01','dev-01','synced',0,1,NULL),
('sync-02','dev-02','queued',3,2,'Low battery; waiting for charging'),
('sync-03','dev-03','synced',0,1,NULL),
('sync-04','dev-04','recovery_required',5,4,'Device has not checked in; recovery review required')
ON CONFLICT (id) DO NOTHING;