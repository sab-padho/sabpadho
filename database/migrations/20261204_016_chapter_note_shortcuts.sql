-- Optional bilingual memory cues for learner-facing chapter notes.
begin;

alter table public.chapter_notes
    add column if not exists shortcuts jsonb not null default '[]'::jsonb;

commit;
