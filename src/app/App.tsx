import { useEffect, useState } from 'react';
import { getSceneById } from '@/app/scene-registry';
import SceneShell, { type OpeningMusic } from '@/components/SceneShell';
import NameEntrance from '@/components/NameEntrance';
import { JourneyAudio } from '@/audio/journeyAudio';
import type { SceneVariant } from '@/engine/core/scene-context';

const scene = getSceneById('snowy-christmas-eve');
export default function App() {
  const [entry, setEntry] = useState<{ variant: SceneVariant; openingMusic?: OpeningMusic } | null>(() =>
    new URLSearchParams(window.location.search).get('scene') === 'snow' ? { variant: 'snow' } : null);
  const [audio] = useState(() => new JourneyAudio());
  useEffect(() => () => { void audio.dispose().catch(() => {}); }, [audio]);

  function lightTree(variant: Exclude<SceneVariant, 'snow'>) {
    // Start inside the name form's submit gesture so the browser permits sound.
    const started = audio.setMusicPlaying(true).then(() => true, () => false);
    setEntry({ variant, openingMusic: { audio, started } });
  }

  if (!scene) throw new Error('Missing the Snowy Christmas Eve scene');
  return entry ? <SceneShell key={entry.variant} scene={scene} variant={entry.variant} openingMusic={entry.openingMusic} />
    : <NameEntrance onChoose={lightTree} />;
}
