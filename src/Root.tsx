import { useEffect } from 'react';
import App from './App';
import Game from './game/Game';
import Levels from './game/Levels';
import { LEVELS } from './game/levels';
import { useRoute } from './router';

export default function Root() {
  const route = useRoute(LEVELS.length);

  const title =
    route.page === 'explore'
      ? 'English spelling generator'
      : route.page === 'play'
        ? `Level ${route.level} · Sound it out`
        : 'Sound it out';
  useEffect(() => {
    document.title = title;
  }, [title]);

  if (route.page === 'explore') return <App />;
  // a fresh board for every level
  if (route.page === 'play') return <Game key={route.level} level={route.level} />;
  return <Levels />;
}
