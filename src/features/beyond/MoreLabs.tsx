import { TimeMachine, Galaxy, Creator, Impact, Mission, Training, Waves } from './Experiments';
import type { AppLanguage } from '../../i18n';
export default function MoreLabs({ id, lang }: { id: string; lang: AppLanguage }) {
  switch (id) {
    case 'time':
      return <TimeMachine />;
    case 'galaxy':
      return <Galaxy />;
    case 'planet':
      return <Creator />;
    case 'impact':
      return <Impact />;
    case 'mission':
      return <Mission lang={lang} />;
    case 'training':
      return <Training />;
    case 'waves':
      return <Waves />;
    case 'sound':
      return <Waves sound />;
    default:
      return null;
  }
}
