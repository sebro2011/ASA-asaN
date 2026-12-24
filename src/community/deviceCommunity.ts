import type { SupabaseClient } from '@supabase/supabase-js';
import type { SupportedLanguage } from '../i18n/translations';

export function isDeviceCommunity(client: SupabaseClient | null) {
  return !!client && 'localOnly' in client && client.localOnly === true;
}

export function deviceCopy(lang: SupportedLanguage) {
  const tr = (en: string, si: string, ta: string) => lang === 'si' ? si : lang === 'ta' ? ta : en;
  const save = tr('Save on this device', 'මෙම උපාංගයේ සුරකින්න', 'இந்தச் சாதனத்தில் சேமி');
  const saved = tr('Saved on this device.', 'මෙම උපාංගයේ සුරැකුණා.', 'இந்தச் சாதனத்தில் சேமிக்கப்பட்டது.');
  return {
    feed: {
      intro: tr('Posts, groups and replies stay in this browser. Copy a post to share it elsewhere. Keep personal details private.',
        'පළ කිරීම්, කණ්ඩායම් සහ පිළිතුරු මෙම බ්‍රවුසරයේ පමණක් සුරැකේ. වෙනත් තැනක බෙදා ගැනීමට පිටපත් කරන්න. පෞද්ගලික තොරතුරු ඇතුළත් නොකරන්න.',
        'பதிவுகள், குழுக்கள், பதில்கள் இந்த உலாவியில் மட்டும் சேமிக்கப்படும். பகிரப் பதிவை நகலெடுக்கவும். தனிப்பட்ட விவரங்களைத் தவிர்க்கவும்.'),
      publish: save, saved, send: tr('Add comment', 'අදහස එක් කරන්න', 'கருத்துச் சேர்'),
      empty: tr('Start with a question or record a discovery.', 'ප්‍රශ්නයක් හෝ නිරීක්ෂණයක් එක් කරන්න.', 'கேள்வி அல்லது கண்டுபிடிப்பைப் பதிவிடுக.')
    },
    profile: { name: tr('Nickname','අන්වර්ථ නාමය','புனைப்பெயர்'), save, saved },
    groups: { send: save, publish: save, saved, description: tr('Organize your observations into groups on this device.',
      'මෙම උපාංගයේ නිරීක්ෂණ කණ්ඩායම් අනුව සංවිධානය කරන්න.', 'இந்தச் சாதனத்தில் குறிப்புகளைக் குழுக்களாக ஒழுங்கமைக்கவும்.') },
    bookmarks: tr('Bookmarks','සුරැකි දෑ','புக்மார்க்குகள்'),
    bookmark: tr('Bookmark','සුරකින්න','புக்மார்க்'),
    unmark: tr('Remove bookmark','සුරැකි දැයින් ඉවත් කරන්න','புக்மார்க்கை நீக்கு'),
    copy: tr('Copy post','පළ කිරීම පිටපත් කරන්න','பதிவை நகலெடு'),
    copied: tr('Post copied.','පිටපත් කළා.','பதிவு நகலெடுக்கப்பட்டது.'),
    search: tr('Search posts, names and replies','පළ කිරීම්, නම් සහ අදහස් සොයන්න','பதிவுகள், பெயர்கள், பதில்களைத் தேடுக'),
    prompt: tr('I observed…\nMy question is…\nSource: ', 'මගේ නිරීක්ෂණය…\nමගේ ප්‍රශ්නය…\nමූලාශ්‍රය: ', 'என் கவனிப்பு…\nஎன் கேள்வி…\nஆதாரம்: '),
    template: tr('Observation template', 'නිරීක්ෂණ ආකෘතිය', 'கவனிப்புப் படிவம்'),
  };
}
