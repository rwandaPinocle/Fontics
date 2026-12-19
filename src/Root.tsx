import { useEffect } from 'react';
import App from './App';
import Crossword from './game/Crossword';
import Levels from './game/Levels';
import { CROSSWORDS } from './game/crosswords';
import { useRoute } from './router';

export default function Root() {
  const route = useRoute(CROSSWORDS.length);

  const title =
    route.page === 'explore'
      ? 'Spelling explorer · Fontics'
      : route.page === 'play'
        ? `${CROSSWORDS[route.level - 1].title} · Fontics`
        : 'Fontics';
  useEffect(() => {
    document.title = title;
  }, [title]);

  if (route.page === 'explore') return <App />;
  // a fresh grid for every puzzle
  if (route.page === 'play') return <Crossword key={route.level} level={route.level} />;
  return <Levels />;
}
