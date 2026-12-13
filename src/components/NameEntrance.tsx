import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Sparkle } from 'lucide-react';
import type { SceneVariant } from '@/engine/core/scene-context';

const recipients = new Map<string, Exclude<SceneVariant, 'snow'>>([
  ['周璇', 'gold'],
  ['林裕潼', 'ice'],
]);

export default function NameEntrance({ onChoose }: { onChoose: (variant: Exclude<SceneVariant, 'snow'>) => void }) {
  const [writing, setWriting] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => { if (writing) heading.current?.focus(); }, [writing]);

  function lightTree(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const entered = name.trim();
    const variant = recipients.get(entered);
    if (variant) onChoose(variant);
    else setError(entered ? '这个名字暂时找不到对应的圣诞树，请检查一下。' : '请先写下你的名字。');
  }

  return (
    <main className="name-entrance" data-step={writing ? 'name' : 'welcome'}>
      <div aria-hidden="true" className="entrance-sky" />
      <div className="entrance-layout" key={writing ? 'form' : 'welcome'}>
        <div className="entrance-starlight" aria-hidden="true"><i /><i /><i /><Sparkle /></div>
        {writing ? (
          <form className="entrance-card" noValidate onSubmit={lightTree}>
            <h1 ref={heading} tabIndex={-1}>写下你的名字</h1>
            <label htmlFor="recipient-name" className="entrance-label">你的名字</label>
            <input id="recipient-name" type="text" value={name} maxLength={32} placeholder="在这里写下名字"
              autoComplete="off" enterKeyHint="go" spellCheck={false} aria-invalid={Boolean(error)}
              aria-describedby={error ? 'entrance-error' : undefined}
              onChange={event => { setName(event.currentTarget.value); setError(''); }} />
            {error && <p className="entrance-error" id="entrance-error" role="alert">{error}</p>}
            <button type="submit" className="entrance-primary">点亮圣诞树 <Sparkle aria-hidden="true" /></button>
            <button type="button" className="entrance-back" onClick={() => { setWriting(false); setError(''); }}>
              <ArrowLeft aria-hidden="true" /> 返回
            </button>
          </form>
        ) : (
          <section className="entrance-welcome" aria-labelledby="welcome-title">
            <h1 id="welcome-title">为你点亮一颗圣诞树</h1>
            <button className="entrance-primary" type="button" onClick={() => setWriting(true)}>
              写下你的名字 <ArrowRight aria-hidden="true" />
            </button>
          </section>
        )}
      </div>
    </main>
  );
}
