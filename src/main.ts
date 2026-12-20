import './style.css';
import { Game } from './game/Game';

const game = new Game(document.getElementById('app')!);
if (import.meta.env.DEV) (window as unknown as { game: Game }).game = game;
