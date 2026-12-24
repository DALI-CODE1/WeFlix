import type { GroupVibe, MovieRecommendation, RoomSession } from '@/types/room'

const VIBE_QUIPS: Record<GroupVibe, string> = {
  friends: 'Friends night: the snacks are still up for debate.',
  partner: 'Date night: picking the movie is the real plot twist.',
  family: 'Family movie night: even the popcorn gets a vote.',
  mixed: 'Mixed group, one shared goal: do not run out of popcorn.',
}

const GENRE_QUIPS: Array<[string, string]> = [
  ['horror', "Horror pick? I'll be brave. Keep the lights on, though."],
  ['comedy', "Comedy night: I'll try not to laugh before the punchline."],
  ['action', 'Action picked. I promise not to flinch at the car chases.'],
  ['animation', 'Animation picked. I am emotionally prepared for the credits.'],
  ['romance', 'Romance is in the air. I ship this pick.'],
  ['thriller', 'Thriller night: the last popcorn is the real cliffhanger.'],
  ['science fiction', 'Sci-fi night: still no movie about choosing a movie.'],
  ['sci-fi', 'Sci-fi night: still no movie about choosing a movie.'],
  ['drama', 'Drama picked. At least the plot has fewer opinions than us.'],
]

export function getLobbyMascotQuip(
  room: Pick<RoomSession, 'vibe' | 'participants'>,
): string {
  const vetoCount = room.participants.filter(
    (participant) => participant.input?.veto.trim(),
  ).length

  if (vetoCount > 1) {
    return `${vetoCount} vetoes? That watchlist has excellent boundaries.`
  }
  if (vetoCount === 1) {
    return 'One veto noted. The dealbreaker has been dealt with.'
  }
  return VIBE_QUIPS[room.vibe]
}

export function getMovieMascotQuip(
  recommendations: MovieRecommendation[],
): string {
  const topPick =
    recommendations.find((recommendation) => recommendation.rank === 1) ??
    recommendations[0]

  for (const genre of topPick?.genres ?? []) {
    const normalizedGenre = genre.toLowerCase()
    const match = GENRE_QUIPS.find(([keyword]) =>
      normalizedGenre.includes(keyword),
    )
    if (match) return match[1]
  }

  return 'Top 3 secured. Now the popcorn gets its moment.'
}
