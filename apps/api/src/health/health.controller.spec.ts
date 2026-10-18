import { Test } from '@nestjs/testing';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('returns process health without external dependencies', async () => {
    const module = await Test.createTestingModule({
      controllers: [HealthController],
    }).compile();

    expect(module.get(HealthController).getHealth()).toEqual({
      status: 'ok',
    });
    await module.close();
  });
});
