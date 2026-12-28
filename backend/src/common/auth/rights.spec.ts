import { ForbiddenException } from '@nestjs/common';
import { assertRight, can, effectiveRights, missingRight, RIGHTS, ROLE_RIGHTS } from './rights.js';
import { inBoth } from '../i18n/language.js';

describe('effectiveRights (phase 1, piece 3)', () => {
  it('admins have every right, whatever is stored', () => {
    for (const role of ['admin', 'superadmin']) {
      expect(effectiveRights({ role, rights: [], customRights: true })).toEqual([...RIGHTS]);
    }
  });

  it('a person never customised follows the role, so a new default reaches them', () => {
    expect(effectiveRights({ role: 'employee', rights: [], customRights: false })).toEqual(['booking.cost']);
    expect(effectiveRights({ role: 'branch_manager', rights: ['record.delete'], customRights: false })).toEqual(ROLE_RIGHTS.branch_manager);
  });

  it('branch managers may not void entries or delete records by default', () => {
    expect(ROLE_RIGHTS.branch_manager).not.toContain('entry.void');
    expect(ROLE_RIGHTS.branch_manager).not.toContain('record.delete');
    expect(ROLE_RIGHTS.branch_manager).toContain('profit.view');
  });

  it('a customised person has exactly their list, in the usual order, without unknown keys', () => {
    const rights = effectiveRights({ role: 'employee', rights: ['list.export', 'gone.right', 'money.refund'], customRights: true });
    expect(rights).toEqual(['money.refund', 'list.export']);
    // An empty custom list really means "nothing", not "the role's defaults".
    expect(effectiveRights({ role: 'branch_manager', rights: [], customRights: true })).toEqual([]);
  });
});

describe('can / assertRight', () => {
  it('reads the effective list', () => {
    expect(can({ rights: ['money.refund'] }, 'money.refund')).toBe(true);
    expect(can({ rights: ['money.refund'] }, 'expense.record')).toBe(false);
    expect(() => assertRight({ rights: [] }, 'expense.record')).toThrow(ForbiddenException);
  });

  it('the refusal names the missing right, in Arabic and French', () => {
    const { ar, fr } = inBoth(() => missingRight('expense.record').message);
    expect(ar).toContain('تسجيل المصروفات');
    expect(fr).toContain('enregistrer des dépenses');
  });
});
