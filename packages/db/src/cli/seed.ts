import { loadDemo } from './load';
import { runCommand } from './run';

await runCommand(({ db }) => loadDemo(db));
