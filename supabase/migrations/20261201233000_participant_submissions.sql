alter table public.parties
  add column if not exists reveal_at timestamptz;

alter table public.clips
  add column if not exists submitted_by uuid references public.participants(id) on delete set null,
  add column if not exists submitter_name text,
  add column if not exists is_public boolean not null default false,
  add column if not exists published_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

alter table public.clips
  add constraint clips_submitter_name_length
  check (submitter_name is null or char_length(submitter_name) <= 40);

update public.clips
set is_public = true,
    published_at = coalesce(published_at, created_at)
where submitted_by is null;

create index if not exists clips_party_youtube_id_idx
  on public.clips (party_id, youtube_id);

create or replace function public.private_party_state(p_party_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  select jsonb_build_object(
    'party', jsonb_build_object(
      'id', p.id,
      'slug', p.slug,
      'name', p.name,
      'votingOpen', p.voting_open,
      'revealAt', p.reveal_at,
      'revealed', p.reveal_at is null or p.reveal_at <= now()
    ),
    'clips', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', visible.id,
          'title', visible.title,
          'youtubeId', visible.youtube_id,
          'position', visible.position,
          'voteCount', visible.vote_count,
          'score', visible.score,
          'myRating', visible.my_rating,
          'isPublic', true,
          'publishedAt', visible.published_at,
          'submitterName', visible.submitter_name,
          'submittedByParticipant', visible.submitted_by is not null,
          'isMine', visible.submitted_by = auth.uid()
        )
        order by visible.position
      )
      from (
        select
          clip.id,
          clip.title,
          clip.youtube_id,
          clip.position,
          clip.published_at,
          clip.submitter_name,
          clip.submitted_by,
          count(rating.participant_id)::integer as vote_count,
          case
            when count(rating.participant_id) = 0 then null
            else round(avg((rating.funny + rating.creative + rating.christmas) / 3.0)::numeric, 2)
          end as score,
          (
            select jsonb_build_object(
              'funny', mine.funny,
              'creative', mine.creative,
              'christmas', mine.christmas
            )
            from public.ratings mine
            where mine.clip_id = clip.id
              and mine.participant_id = auth.uid()
          ) as my_rating
        from public.clips clip
        left join public.ratings rating on rating.clip_id = clip.id
        where clip.party_id = p_party_id
          and clip.is_public
          and (p.reveal_at is null or p.reveal_at <= now())
        group by clip.id
      ) visible
    ), '[]'::jsonb),
    'mySubmissions', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', owned.id,
          'title', owned.title,
          'youtubeId', owned.youtube_id,
          'position', owned.position,
          'voteCount', owned.vote_count,
          'score', owned.score,
          'myRating', null,
          'isPublic', owned.is_public,
          'publishedAt', owned.published_at,
          'submitterName', owned.submitter_name,
          'submittedByParticipant', true,
          'isMine', true
        )
        order by owned.created_at desc
      )
      from (
        select
          clip.id,
          clip.title,
          clip.youtube_id,
          clip.position,
          clip.is_public,
          clip.published_at,
          clip.submitter_name,
          clip.created_at,
          count(rating.participant_id)::integer as vote_count,
          case
            when count(rating.participant_id) = 0 then null
            else round(avg((rating.funny + rating.creative + rating.christmas) / 3.0)::numeric, 2)
          end as score
        from public.clips clip
        left join public.ratings rating on rating.clip_id = clip.id
        where clip.party_id = p_party_id
          and clip.submitted_by = auth.uid()
        group by clip.id
      ) owned
    ), '[]'::jsonb)
  )
  into v_result
  from public.parties p
  where p.id = p_party_id;

  return v_result;
end;
$$;

create or replace function public.admin_party_state(p_party_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  select jsonb_build_object(
    'party', jsonb_build_object(
      'id', p.id,
      'slug', p.slug,
      'name', p.name,
      'votingOpen', p.voting_open,
      'revealAt', p.reveal_at,
      'revealed', p.reveal_at is null or p.reveal_at <= now()
    ),
    'clips', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', managed.id,
          'title', managed.title,
          'youtubeId', managed.youtube_id,
          'position', managed.position,
          'voteCount', managed.vote_count,
          'score', managed.score,
          'myRating', null,
          'isPublic', managed.is_public,
          'publishedAt', managed.published_at,
          'submitterName', managed.submitter_name,
          'submittedByParticipant', managed.submitted_by is not null,
          'isMine', false
        )
        order by managed.position
      )
      from (
        select
          clip.id,
          clip.title,
          clip.youtube_id,
          clip.position,
          clip.is_public,
          clip.published_at,
          clip.submitter_name,
          clip.submitted_by,
          count(rating.participant_id)::integer as vote_count,
          case
            when count(rating.participant_id) = 0 then null
            else round(avg((rating.funny + rating.creative + rating.christmas) / 3.0)::numeric, 2)
          end as score
        from public.clips clip
        left join public.ratings rating on rating.clip_id = clip.id
        where clip.party_id = p_party_id
        group by clip.id
      ) managed
    ), '[]'::jsonb),
    'mySubmissions', '[]'::jsonb
  )
  into v_result
  from public.parties p
  where p.id = p_party_id;

  return v_result;
end;
$$;

create or replace function public.save_my_clip(
  p_slug text,
  p_clip_id uuid,
  p_title text,
  p_youtube_id text,
  p_submitter_name text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_party public.parties%rowtype;
  v_clip public.clips%rowtype;
begin
  select party.* into v_party
  from public.parties party
  join public.participants participant on participant.party_id = party.id
  where participant.id = auth.uid()
    and party.slug = lower(trim(p_slug))
  for update of party;

  if v_party.id is null then
    raise exception 'Join the party before adding a clip';
  end if;
  if coalesce(char_length(trim(p_title)), 0) not between 1 and 100 then
    raise exception 'Clip title must be between 1 and 100 characters';
  end if;
  if coalesce(p_youtube_id, '') !~ '^[A-Za-z0-9_-]{11}$' then
    raise exception 'Invalid YouTube video ID';
  end if;
  if char_length(trim(p_submitter_name)) > 40 then
    raise exception 'Nickname must be 40 characters or fewer';
  end if;

  if exists (
    select 1
    from public.clips duplicate
    where duplicate.party_id = v_party.id
      and duplicate.youtube_id = p_youtube_id
      and duplicate.id is distinct from p_clip_id
  ) then
    raise exception 'That YouTube video has already been added to this party';
  end if;

  if p_clip_id is null then
    insert into public.clips (
      party_id,
      submitted_by,
      submitter_name,
      title,
      youtube_id,
      position,
      is_public
    )
    select
      v_party.id,
      auth.uid(),
      nullif(trim(p_submitter_name), ''),
      trim(p_title),
      p_youtube_id,
      coalesce(max(position), 0) + 1,
      false
    from public.clips
    where party_id = v_party.id;
  else
    select * into v_clip
    from public.clips
    where id = p_clip_id
      and party_id = v_party.id
      and submitted_by = auth.uid()
    for update;

    if v_clip.id is null then
      raise exception 'You can only edit clips you submitted';
    end if;
    if v_clip.is_public and v_party.reveal_at is not null and v_party.reveal_at <= now() then
      raise exception 'Public clips can no longer be edited after reveal';
    end if;

    update public.clips
    set title = trim(p_title),
        youtube_id = p_youtube_id,
        submitter_name = nullif(trim(p_submitter_name), ''),
        updated_at = now()
    where id = p_clip_id;
  end if;

  return public.private_party_state(v_party.id);
end;
$$;

create or replace function public.set_my_clip_public(
  p_slug text,
  p_clip_id uuid,
  p_is_public boolean,
  p_submitter_name text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_party public.parties%rowtype;
  v_clip public.clips%rowtype;
begin
  select party.* into v_party
  from public.parties party
  join public.participants participant on participant.party_id = party.id
  where participant.id = auth.uid()
    and party.slug = lower(trim(p_slug))
  for update of party;

  select * into v_clip
  from public.clips
  where id = p_clip_id
    and party_id = v_party.id
    and submitted_by = auth.uid()
  for update;

  if v_clip.id is null then
    raise exception 'You can only publish clips you submitted';
  end if;
  if p_is_public is null then
    raise exception 'Publication state is required';
  end if;
  if not p_is_public and v_clip.is_public
     and v_party.reveal_at is not null
     and v_party.reveal_at <= now() then
    raise exception 'A live public clip can no longer be unpublished';
  end if;
  if char_length(trim(p_submitter_name)) > 40 then
    raise exception 'Nickname must be 40 characters or fewer';
  end if;

  update public.clips
  set is_public = p_is_public,
      submitter_name = nullif(trim(p_submitter_name), ''),
      published_at = case when p_is_public then coalesce(published_at, now()) else null end,
      updated_at = now()
  where id = p_clip_id;

  return public.private_party_state(v_party.id);
end;
$$;

create or replace function public.delete_my_clip(p_slug text, p_clip_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_party public.parties%rowtype;
  v_clip public.clips%rowtype;
begin
  select party.* into v_party
  from public.parties party
  join public.participants participant on participant.party_id = party.id
  where participant.id = auth.uid()
    and party.slug = lower(trim(p_slug))
  for update of party;

  select * into v_clip
  from public.clips
  where id = p_clip_id
    and party_id = v_party.id
    and submitted_by = auth.uid()
  for update;

  if v_clip.id is null then
    raise exception 'You can only delete clips you submitted';
  end if;
  if v_clip.is_public and v_party.reveal_at is not null and v_party.reveal_at <= now() then
    raise exception 'A live public clip can only be removed by the organizer';
  end if;

  delete from public.clips where id = v_clip.id;
  return public.private_party_state(v_party.id);
end;
$$;

create or replace function public.rate_clip(
  p_clip_id uuid,
  p_funny smallint,
  p_creative smallint,
  p_christmas smallint
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_party_id uuid;
begin
  if p_funny not between 1 and 5
     or p_creative not between 1 and 5
     or p_christmas not between 1 and 5 then
    raise exception 'Every category must have a rating from 1 to 5';
  end if;

  select clip.party_id into v_party_id
  from public.clips clip
  join public.participants participant on participant.party_id = clip.party_id
  join public.parties party on party.id = clip.party_id
  where clip.id = p_clip_id
    and participant.id = auth.uid()
    and clip.is_public
    and (party.reveal_at is null or party.reveal_at <= now())
    and party.voting_open;

  if v_party_id is null then
    raise exception 'This clip is not available for rating yet';
  end if;

  insert into public.ratings (clip_id, participant_id, funny, creative, christmas, updated_at)
  values (p_clip_id, auth.uid(), p_funny, p_creative, p_christmas, now())
  on conflict (clip_id, participant_id) do update
  set funny = excluded.funny,
      creative = excluded.creative,
      christmas = excluded.christmas,
      updated_at = now();

  return public.private_party_state(v_party_id);
end;
$$;

create or replace function public.admin_manage_party(
  p_slug text,
  p_secret text,
  p_action text,
  p_payload jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_party public.parties%rowtype;
  v_clip_id uuid;
begin
  select * into v_party
  from public.parties
  where slug = lower(trim(p_slug))
  for update;

  if v_party.id is null or crypt(p_secret, v_party.organizer_password_hash) <> v_party.organizer_password_hash then
    raise exception 'Incorrect organizer password';
  end if;

  case p_action
    when 'get_state' then
      null;
    when 'toggle_voting' then
      update public.parties
      set voting_open = not voting_open, updated_at = now()
      where id = v_party.id;
    when 'set_reveal_at' then
      if nullif(p_payload ->> 'revealAt', '') is null then
        update public.parties
        set reveal_at = null, updated_at = now()
        where id = v_party.id;
      else
        update public.parties
        set reveal_at = (p_payload ->> 'revealAt')::timestamptz,
            updated_at = now()
        where id = v_party.id;
      end if;
    when 'save_clip' then
      v_clip_id := nullif(p_payload ->> 'id', '')::uuid;
      if coalesce(trim(p_payload ->> 'title'), '') = '' then
        raise exception 'Clip title is required';
      end if;
      if coalesce(p_payload ->> 'youtubeId', '') !~ '^[A-Za-z0-9_-]{11}$' then
        raise exception 'Invalid YouTube video ID';
      end if;
      if exists (
        select 1
        from public.clips duplicate
        where duplicate.party_id = v_party.id
          and duplicate.youtube_id = p_payload ->> 'youtubeId'
          and duplicate.id is distinct from v_clip_id
      ) then
        raise exception 'That YouTube video has already been added to this party';
      end if;

      if v_clip_id is not null then
        update public.clips
        set title = trim(p_payload ->> 'title'),
            youtube_id = p_payload ->> 'youtubeId',
            position = coalesce((p_payload ->> 'position')::integer, position),
            is_public = true,
            published_at = coalesce(published_at, now()),
            updated_at = now()
        where id = v_clip_id and party_id = v_party.id;
      else
        insert into public.clips (
          party_id,
          title,
          youtube_id,
          position,
          is_public,
          published_at
        )
        select
          v_party.id,
          trim(p_payload ->> 'title'),
          p_payload ->> 'youtubeId',
          coalesce(max(position), 0) + 1,
          true,
          now()
        from public.clips
        where party_id = v_party.id;
      end if;
    when 'delete_clip' then
      delete from public.clips
      where id = nullif(p_payload ->> 'id', '')::uuid
        and party_id = v_party.id;
    else
      raise exception 'Unknown organizer action';
  end case;

  return public.admin_party_state(v_party.id);
end;
$$;

revoke all on function public.private_party_state(uuid) from public, anon, authenticated;
revoke all on function public.admin_party_state(uuid) from public, anon, authenticated;
revoke all on function public.save_my_clip(text, uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.set_my_clip_public(text, uuid, boolean, text) from public, anon, authenticated;
revoke all on function public.delete_my_clip(text, uuid) from public, anon, authenticated;

grant execute on function public.save_my_clip(text, uuid, text, text, text) to anon, authenticated;
grant execute on function public.set_my_clip_public(text, uuid, boolean, text) to anon, authenticated;
grant execute on function public.delete_my_clip(text, uuid) to anon, authenticated;
grant execute on function public.rate_clip(uuid, smallint, smallint, smallint) to anon, authenticated;
grant execute on function public.admin_manage_party(text, text, text, jsonb) to anon, authenticated;
