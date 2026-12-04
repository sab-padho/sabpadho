-- Structured bilingual study notes for PDF/AI imports and learner rendering.
-- Keep legacy columns intact while migrating old note rows into the clearer fields.
begin;

alter table public.chapter_notes
    add column if not exists title_en text not null default '',
    add column if not exists content_en text not null default '',
    add column if not exists content_hi text not null default '',
    add column if not exists key_points_en jsonb not null default '[]'::jsonb,
    add column if not exists sections jsonb not null default '[]'::jsonb,
    add column if not exists source_filename text;

update public.chapter_notes
set title_en = coalesce(nullif(title_en, ''), title),
    content_en = coalesce(nullif(content_en, ''), summary, ''),
    content_hi = coalesce(nullif(content_hi, ''), summary_hi, ''),
    key_points_en = case
        when key_points_en = '[]'::jsonb and jsonb_typeof(key_points) = 'array' then key_points
        else key_points_en
    end,
    source_filename = coalesce(source_filename, source_file)
where title_en = ''
   or content_en = ''
   or content_hi = ''
   or key_points_en = '[]'::jsonb
   or source_filename is null;

create index if not exists chapter_notes_sections_gin_idx
    on public.chapter_notes using gin (sections);

commit;
