import camera from '../../ready-made/camera.py?raw';
import dialogue from '../../ready-made/dialogue.py?raw';
import health from '../../ready-made/health.py?raw';
import menu from '../../ready-made/menu.py?raw';
import patrol from '../../ready-made/patrol.py?raw';
import platformer from '../../ready-made/platformer.py?raw';
import saveCodes from '../../ready-made/save_codes.py?raw';
import score from '../../ready-made/score.py?raw';
import topDown from '../../ready-made/top_down.py?raw';

// Scripts people can drop into a game. A sprite script is given to a sprite; a module is added
// as its own file, for other scripts to import.

export interface ReadyMade {
  id: string;
  title: string;
  description: string;
  kind: 'sprite' | 'module';
  source: string;
}

export const READY_MADE: ReadyMade[] = [
  {
    id: 'top_down',
    title: 'Top-down movement',
    description: 'Walks in eight directions with the arrow keys or WASD.',
    kind: 'sprite',
    source: topDown,
  },
  {
    id: 'platformer',
    title: 'Platformer movement',
    description: 'Runs and jumps, with gravity, variable jump height, coyote time and jump buffering.',
    kind: 'sprite',
    source: platformer,
  },
  {
    id: 'health',
    title: 'Health and lives',
    description: 'Hurting, healing, lives, and a moment of safety after each hit.',
    kind: 'module',
    source: health,
  },
  {
    id: 'score',
    title: 'Coins and score',
    description: 'Points, coins, a best score and extra lives for coins.',
    kind: 'module',
    source: score,
  },
  {
    id: 'patrol',
    title: 'Enemy patrol',
    description: 'Walks back and forth and tells the game when it touches the player.',
    kind: 'sprite',
    source: patrol,
  },
  {
    id: 'dialogue',
    title: 'Dialogue',
    description: 'Lines a sprite says one after another, waiting for the player.',
    kind: 'module',
    source: dialogue,
  },
  {
    id: 'camera',
    title: 'Camera follow',
    description: 'A camera that follows the player around a world bigger than the stage.',
    kind: 'module',
    source: camera,
  },
  {
    id: 'save_codes',
    title: 'Save codes',
    description: 'A short code for the player’s progress, to carry on another day.',
    kind: 'module',
    source: saveCodes,
  },
  {
    id: 'menu',
    title: 'Title menu',
    description: 'A title screen with Play, Difficulty and How to play.',
    kind: 'sprite',
    source: menu,
  },
];
