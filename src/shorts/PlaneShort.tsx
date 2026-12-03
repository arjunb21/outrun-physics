/** Placeholder: the generic one-plane explainer (built from a PlaneSpec). Replaced by the real composition. */
import {AbsoluteFill} from 'remotion';
import type {PlaneSpec} from './spec';

/** start/dur: seconds, from the recorded voice */
export type PlaneTimedLine = PlaneSpec['lines'][number] & {start: number; dur: number};
export type PlaneShortProps = {spec: Omit<PlaneSpec, 'lines'>; lines: PlaneTimedLine[]; total: number};

export const PlaneShort: React.FC<PlaneShortProps> = () => <AbsoluteFill style={{background: '#0e0f13'}} />;
