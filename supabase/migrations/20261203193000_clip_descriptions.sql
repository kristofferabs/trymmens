alter table public.clips
  add column if not exists description text not null default '',
  add constraint clips_description_length check (char_length(description) <= 500);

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
      'revealed', p.reveal_at is null or p.reveal_at <= now(),
      'mode', p.mode,
      'activeClipId', p.active_clip_id,
      'showroomVotingOpen', p.showroom_voting_open,
      'scoresRevealed', p.scores_revealed
    ),
    'clips', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', visible.id,
          'title', visible.title,
          'description', visible.description,
          'youtubeId', visible.youtube_id,
          'position', visible.position,
          'voteCount', visible.vote_count,
          'score', case when p.scores_revealed then visible.score else null end,
          'isTopTen', visible.is_top_ten,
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
          clip.description,
          clip.youtube_id,
          clip.position,
          clip.published_at,
          clip.submitter_name,
          clip.submitted_by,
          count(rating.participant_id)::integer as vote_count,
          case
            when count(rating.participant_id) = 0 then null
            else round(avg(rating.score), 1)
          end as score,
          case
            when count(rating.participant_id) = 0 then false
            else dense_rank() over (order by avg(rating.score) desc) <= 10
          end as is_top_ten,
          (
            select mine.score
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
          'description', owned.description,
          'youtubeId', owned.youtube_id,
          'position', owned.position,
          'voteCount', owned.vote_count,
          'score', case when p.scores_revealed then owned.score else null end,
          'isTopTen', owned.is_top_ten,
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
          clip.description,
          clip.youtube_id,
          clip.position,
          clip.is_public,
          clip.published_at,
          clip.submitter_name,
          clip.created_at,
          count(rating.participant_id)::integer as vote_count,
          case
            when count(rating.participant_id) = 0 then null
            else round(avg(rating.score), 1)
          end as score,
          false as is_top_ten
        from public.clips clip
        left join public.ratings rating on rating.clip_id = clip.id
        where clip.party_id = p_party_id
          and clip.submitted_by = auth.uid()
        group by clip.id
      ) owned
    ), '[]'::jsonb),
    'publisherStats', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'name', publisher.name,
          'clipCount', publisher.clip_count
        )
        order by publisher.clip_count desc, publisher.name
      )
      from (
        select
          coalesce(nullif(trim(clip.submitter_name), ''), 'Anonymous guest') as name,
          count(*)::integer as clip_count
        from public.clips clip
        where clip.party_id = p_party_id
          and clip.submitted_by is not null
          and clip.is_public
        group by 1
      ) publisher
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
      'revealed', p.reveal_at is null or p.reveal_at <= now(),
      'mode', p.mode,
      'activeClipId', p.active_clip_id,
      'showroomVotingOpen', p.showroom_voting_open,
      'scoresRevealed', p.scores_revealed
    ),
    'clips', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', managed.id,
          'title', managed.title,
          'description', managed.description,
          'youtubeId', managed.youtube_id,
          'position', managed.position,
          'voteCount', managed.vote_count,
          'score', case when p.scores_revealed then managed.score else null end,
          'isTopTen', managed.is_top_ten,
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
          clip.description,
          clip.youtube_id,
          clip.position,
          clip.is_public,
          clip.published_at,
          clip.submitter_name,
          clip.submitted_by,
          count(rating.participant_id)::integer as vote_count,
          case
            when count(rating.participant_id) = 0 then null
            else round(avg(rating.score), 1)
          end as score,
          case
            when count(rating.participant_id) = 0 then false
            else dense_rank() over (order by avg(rating.score) desc) <= 10
          end as is_top_ten
        from public.clips clip
        left join public.ratings rating on rating.clip_id = clip.id
        where clip.party_id = p_party_id
        group by clip.id
      ) managed
    ), '[]'::jsonb),
    'mySubmissions', '[]'::jsonb,
    'publisherStats', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'name', publisher.name,
          'clipCount', publisher.clip_count
        )
        order by publisher.clip_count desc, publisher.name
      )
      from (
        select
          coalesce(nullif(trim(clip.submitter_name), ''), 'Anonymous guest') as name,
          count(*)::integer as clip_count
        from public.clips clip
        where clip.party_id = p_party_id
          and clip.submitted_by is not null
          and clip.is_public
        group by 1
      ) publisher
    ), '[]'::jsonb)
  )
  into v_result
  from public.parties p
  where p.id = p_party_id;

  return v_result;
end;
$$;

drop function if exists public.save_my_clip(text, uuid, text, text, text, boolean);

create or replace function public.save_my_clip(
  p_slug text,
  p_clip_id uuid,
  p_title text,
  p_youtube_id text,
  p_submitter_name text default '',
  p_reset_ratings boolean default false,
  p_description text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_party public.parties%rowtype;
  v_clip public.clips%rowtype;
  v_video_changed boolean;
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
  if char_length(trim(coalesce(p_description, ''))) > 500 then
    raise exception 'Description must be 500 characters or fewer';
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
      description,
      youtube_id,
      position,
      is_public
    )
    select
      v_party.id,
      auth.uid(),
      nullif(trim(p_submitter_name), ''),
      trim(p_title),
      trim(coalesce(p_description, '')),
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
    if v_party.scores_revealed then
      raise exception 'Contributor edits are locked after the final score reveal';
    end if;

    v_video_changed := v_clip.youtube_id <> p_youtube_id;
    if v_video_changed and exists (
      select 1 from public.ratings where clip_id = v_clip.id
    ) and not coalesce(p_reset_ratings, false) then
      raise exception 'Changing this published video requires resetting its scores';
    end if;

    if v_video_changed and coalesce(p_reset_ratings, false) then
      delete from public.ratings where clip_id = v_clip.id;
      update public.parties
      set scores_revealed = false, showroom_voting_open = false, updated_at = now()
      where id = v_party.id;
    end if;

    update public.clips
    set title = trim(p_title),
        description = trim(coalesce(p_description, '')),
        youtube_id = p_youtube_id,
        submitter_name = nullif(trim(p_submitter_name), ''),
        updated_at = now()
    where id = p_clip_id;
  end if;

  return public.private_party_state(v_party.id);
end;
$$;

create or replace function public.admin_save_contribution(
  p_slug text,
  p_secret text,
  p_clip_id uuid,
  p_title text,
  p_youtube_id text,
  p_submitter_name text default '',
  p_description text default '',
  p_reset_ratings boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_party public.parties%rowtype;
  v_clip public.clips%rowtype;
begin
  select * into v_party
  from public.parties
  where slug = lower(trim(p_slug))
  for update;

  if v_party.id is null
     or crypt(p_secret, v_party.organizer_password_hash) <> v_party.organizer_password_hash then
    raise exception 'Incorrect organizer password';
  end if;
  if char_length(trim(coalesce(p_title, ''))) not between 1 and 100 then
    raise exception 'Clip title must be between 1 and 100 characters';
  end if;
  if coalesce(p_youtube_id, '') !~ '^[A-Za-z0-9_-]{11}$' then
    raise exception 'Invalid YouTube video ID';
  end if;
  if char_length(trim(coalesce(p_submitter_name, ''))) > 40 then
    raise exception 'Contributor name must be 40 characters or fewer';
  end if;
  if char_length(trim(coalesce(p_description, ''))) > 500 then
    raise exception 'Description must be 500 characters or fewer';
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
      title,
      description,
      youtube_id,
      position,
      is_public,
      published_at
    )
    select
      v_party.id,
      trim(p_title),
      trim(coalesce(p_description, '')),
      p_youtube_id,
      coalesce(max(position), 0) + 1,
      true,
      now()
    from public.clips
    where party_id = v_party.id;
  else
    select * into v_clip
    from public.clips
    where id = p_clip_id and party_id = v_party.id
    for update;

    if v_clip.id is null then
      raise exception 'Clip not found in this party';
    end if;
    if v_clip.youtube_id <> p_youtube_id
       and exists (select 1 from public.ratings where clip_id = v_clip.id)
       and not coalesce(p_reset_ratings, false) then
      raise exception 'Changing this video requires resetting its scores';
    end if;

    if v_clip.youtube_id <> p_youtube_id
       and coalesce(p_reset_ratings, false) then
      delete from public.ratings where clip_id = v_clip.id;
      update public.parties
      set scores_revealed = false, showroom_voting_open = false, updated_at = now()
      where id = v_party.id;
    end if;

    update public.clips
    set title = trim(p_title),
        description = trim(coalesce(p_description, '')),
        youtube_id = p_youtube_id,
        submitter_name = nullif(trim(p_submitter_name), ''),
        updated_at = now()
    where id = v_clip.id;
  end if;

  return public.admin_party_state(v_party.id);
end;
$$;

revoke all on function public.private_party_state(uuid) from public, anon, authenticated;
revoke all on function public.admin_party_state(uuid) from public, anon, authenticated;
revoke all on function public.save_my_clip(text, uuid, text, text, text, boolean, text) from public, anon, authenticated;
revoke all on function public.admin_save_contribution(text, text, uuid, text, text, text, text, boolean) from public, anon, authenticated;

grant execute on function public.save_my_clip(text, uuid, text, text, text, boolean, text) to anon, authenticated;
grant execute on function public.admin_save_contribution(text, text, uuid, text, text, text, text, boolean) to anon, authenticated;
