import { ShiftsController } from './shifts.controller.js';
import { ShiftsService } from './shifts.service.js';

describe('ShiftsController.open (which branch the till belongs to)', () => {
  const service = { open: vi.fn() };
  const controller = new ShiftsController(service as unknown as ShiftsService);
  beforeEach(() => service.open.mockReset());

  it('staff always open in their own branch, whatever they send', () => {
    const employee = { userId: 'u1', agencyId: 'a1', branchId: 'b-own', role: 'employee' };
    controller.open({ startingCash: 100, branchId: 'b-other' }, employee);
    expect(service.open).toHaveBeenCalledWith('u1', 'a1', 'b-own', 100);
  });

  it('admins may choose a branch, and default to their own', () => {
    const admin = { userId: 'u9', agencyId: 'a1', branchId: null, role: 'admin' };
    controller.open({ startingCash: 0, branchId: 'b2' }, admin);
    expect(service.open).toHaveBeenLastCalledWith('u9', 'a1', 'b2', 0);
    controller.open({ startingCash: 0 }, admin);
    expect(service.open).toHaveBeenLastCalledWith('u9', 'a1', null, 0);
  });
});
