import type { MessageKey } from './en';

// DRAFT Luganda, deliberately CONSERVATIVE: only common interface words the author is reasonably
// confident about. Everything else falls back to English until a fluent speaker translates and
// reviews it. Do not treat this file as production quality.
export const lg: Partial<Record<MessageKey, string>> = {
  'lang.label': 'Olulimi',

  'common.tryAgain': 'Gezaako nate',
  'common.saveChanges': 'Tereka enkyukakyuka',

  'nav.branches': 'Amatabi',
  'nav.team': 'Abakozi',
  'nav.settings': 'Enteekateeka',
  'nav.signOut': 'Fuluma',

  'auth.signIn': 'Yingira',
  'auth.createAccount': 'Kola akawunti',

  'field.email': 'Email',
  'field.fullName': 'Amannya go gonna',
  'field.phone': 'Essimu',
  'field.phoneOptional': 'Essimu (si kyetaagisa)',
  'field.cityOptional': 'Ekibuga (si kyetaagisa)',
  'field.addressOptional': 'Endagiriro (si kyetaagisa)',
  'field.branchName': 'Erinnya ly’ettabi',
  'field.description': 'Ennyonyola',

  'branches.add': 'Gattako ettabi',
  'branches.main': 'Ekikulu',

  'team.colName': 'Erinnya',
  'team.active': 'Akola',

  // Phase 2
  'nav.menu': 'Menu',
  'nav.qr': 'QR code',
  'menu.price': 'Omuwendo',
  'menu.itemName': 'Erinnya ly’emmere',
  'menu.categoryName': 'Erinnya ly’ekika',
  'menu.category': 'Ekika',
  'menu.edit': 'Kyusa',
  'menu.addCategory': 'Gattako ekika',
  'menu.available': 'Kiriwo',
  'menu.unavailable': 'Tekiriiwo',
  'menu.photo': 'Ekifaananyi',
  'menu.popular': 'Ekyettanirwa',
  'menu.optionName': 'Erinnya',
  'menu.removeOption': 'Ggyawo',
  'img.remove': 'Ggyawo',
  'menu.moveUp': 'Waggulu',
  'menu.moveDown': 'Wansi',
  'store.call': 'Kuba essimu',
  'store.closed': 'Kigaddwa',
  'store.hours': 'Essaawa z’okukola',
  'qr.print': 'Ssaamu mu bupapula',
};
