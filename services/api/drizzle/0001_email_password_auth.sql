-- Email/password identity and refresh sessions are included directly in the clean-room
-- baseline migration (0000_initial.sql). Keep this journal slot as a no-op so
-- installations that used the earlier scaffold history can advance consistently.
SELECT 1;
