-- Preserve simulation state, membership, pending kills and controller records during the additive
-- roster and Bell Roads update. Fail closed at startup on any unrecognised source catalogue.
UPDATE zone_checkpoints
SET payload = jsonb_set(payload::jsonb, '{contentHash}', '"3e74c5dd179b90ff4d79e337c8a0e3770cc96fe48bfa7c05a263a936c0ff9f12"'::jsonb)::text
WHERE payload::jsonb->>'contentHash' = '8525863b6eb671ef0cafbbd47098c9aa4041cded93aaa08217bcaf2c11cfea85';
