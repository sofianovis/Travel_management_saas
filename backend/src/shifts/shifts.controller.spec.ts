import { ShiftsController } from './shifts.controller.js';
import { ShiftsService } from './shifts.service.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { Role } from '../common/auth/roles.js';

const signedIn = (over: Partial<AuthUser>): AuthUser =>
  ({ userId: 'u1', email: 'x@example.invalid', role: Role.Employee, isSystemAdmin: false, agencyId: 'a1', branchId: null, rights: [], refundLimit: null, ...over });

describe('ShiftsController.open (which branch the till belongs to)', () => {
  const service = { open: vi.fn() };
  const controller = new ShiftsController(service as unknown as ShiftsService);
  beforeEach(() => service.open.mockReset());

  it('staff always open in their own branch, whatever they send', () => {
    const employee = signedIn({ userId: 'u1', branchId: 'b-own', role: Role.Employee });
    controller.open({ startingCash: 100, branchId: 'b-other' }, employee);
    expect(service.open).toHaveBeenCalledWith('u1', 'a1', 'b-own', 100);
  });

  it('admins may choose a branch, and default to their own', () => {
    const admin = signedIn({ userId: 'u9', branchId: null, role: Role.Admin });
    controller.open({ startingCash: 0, branchId: 'b2' }, admin);
    expect(service.open).toHaveBeenLastCalledWith('u9', 'a1', 'b2', 0);
    controller.open({ startingCash: 0 }, admin);
    expect(service.open).toHaveBeenLastCalledWith('u9', 'a1', null, 0);
  });
});
