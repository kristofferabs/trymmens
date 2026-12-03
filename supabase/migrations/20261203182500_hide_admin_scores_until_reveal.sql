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

revoke all on function public.admin_party_state(uuid) from public, anon, authenticated;
