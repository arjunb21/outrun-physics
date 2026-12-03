/** Placeholder: the generic POV Short (built from a PovSpec). Replaced by the real composition. */
import {AbsoluteFill} from 'remotion';
import type {PovSpec} from './spec';

/** start/dur: seconds, from the recorded voice. clip: public/ path of the Blender shot for scene lines. */
export type PovTimedLine = PovSpec['lines'][number] & {start: number; dur: number; clip?: string};
export type PovSpecShortProps = {title: string; lines: PovTimedLine[]; total: number; endStill?: string};

export const PovSpecShort: React.FC<PovSpecShortProps> = () => <AbsoluteFill style={{background: '#111'}} />;
