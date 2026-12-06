import { describe, expect, it } from 'vitest';
import { MY_WENDLER } from './myProgram';
import type { Exercise, WendlerProgram } from './types';
import {
  advanceWendler,
  applyWendler,
  bbbSets,
  estimatedOneRepMax,
  roundWeight,
  trainingMax,
  validateWendler,
  wendlerSets,
} from './wendler';

const program = (o: Partial<WendlerProgram> = {}): WendlerProgram => ({ ...MY_WENDLER, ...o });
const plan = (p: WendlerProgram) => wendlerSets(p).map((s) => `${s.loadKg}x${s.reps}${s.amrap ? '+' : ''}`);

describe('5/3/1 calculator', () => {
  it('training max is 90% of 1RM', () => {
    expect(trainingMax(program({ oneRepMax: 135 }))).toBeCloseTo(121.5);
    expect(trainingMax(program({ oneRepMax: 132.5 }))).toBeCloseTo(119.25);
  });

  it('rounds to the nearest step', () => {
    expect(roundWeight(101.36, 2.5)).toBe(102.5);
    expect(roundWeight(91.125, 2.5)).toBe(90);
    expect(roundWeight(76.25, 2.5)).toBe(77.5); // halves round up
    expect(roundWeight(66.83, 5)).toBe(65);
  });

  it('reproduces the 132.5 kg cycle from the training notes', () => {
    // Notes: 5x77,5-90-102,5(5)-90 and 3x82,5-95-107,5(3)
    expect(plan(program({ oneRepMax: 132.5, week: 1 }))).toEqual(['77.5x5', '90x5', '102.5x5+', '90x5']);
    expect(plan(program({ oneRepMax: 132.5, week: 2 }))).toEqual(['82.5x3', '95x3', '107.5x3+', '95x3']);
  });

  it('gives the next session for the 135 kg cycle: the 3s week', () => {
    expect(plan(program())).toEqual(['85x3', '97.5x3', '110x3+', '97.5x3']);
    expect(plan(program({ week: 3 }))).toEqual(['90x5', '102.5x3', '115x1+', '102.5x3']);
  });

  it('deload week has no AMRAP and no back-off set; back-off can be switched off', () => {
    expect(plan(program({ week: 4, deload: true }))).toEqual(['47.5x5', '60x5', '72.5x5']);
    // The notes rounded 91.1 kg up to 92.5; the calculator rounds to the nearest 2.5 kg.
    expect(plan(program({ week: 1, backoffSet: false }))).toEqual(['80x5', '90x5', '102.5x5+']);
  });

  it('Boring But Big is 5 × 10 at 55% of the training max', () => {
    expect(bbbSets(program()).map((s) => `${s.loadKg}x${s.reps}`)).toEqual(Array(5).fill('67.5x10'));
    expect(bbbSets(program({ oneRepMax: 132.5 }))[0].loadKg).toBe(65); // matches the notes: 5 x 10x65
  });

  it('advances week by week, then starts a new cycle with +2.5 kg', () => {
    let p = program({ week: 1, oneRepMax: 135 });
    p = advanceWendler(p);
    expect([p.week, p.oneRepMax]).toEqual([2, 135]);
    p = advanceWendler(advanceWendler(p));
    expect([p.week, p.oneRepMax]).toEqual([1, 137.5]);
    const withDeload = advanceWendler(program({ week: 3, deload: true }));
    expect([withDeload.week, withDeload.oneRepMax]).toEqual([4, 135]);
    expect(advanceWendler(withDeload)).toMatchObject({ week: 1, oneRepMax: 137.5 });
  });

  it('estimates 1RM from the AMRAP set (Epley)', () => {
    expect(estimatedOneRepMax(102.5, 6)).toBeCloseTo(123);
    expect(estimatedOneRepMax(110, 1)).toBe(110);
    expect(estimatedOneRepMax(110, 0)).toBe(0);
  });

  it('puts the sets into the matching exercise (ignoring notes in brackets), or adds it on top', () => {
    const exercises: Exercise[] = [
      { name: 'Seated DB shoulder press', sets: 3, reps: 6, loadKg: 26 },
      { name: 'Bench press (5/3/1)', sets: 0, reps: 0, loadKg: 0 },
    ];
    const main = applyWendler(exercises, program(), 'main');
    expect(main[1].setDetails?.map((s) => s.loadKg)).toEqual([85, 97.5, 110, 97.5]);
    expect(main[0]).toBe(exercises[0]);
    const bbb = applyWendler([{ name: 'Low incline DB press', sets: 2, reps: 8, loadKg: 24 }], program(), 'bbb');
    expect(bbb[0]).toMatchObject({ name: 'Bench press (BBB)', sets: 5, reps: 10, loadKg: 67.5 });
    expect(bbb).toHaveLength(2);
  });

  it('validates the program', () => {
    expect(validateWendler(program())).toEqual([]);
    expect(validateWendler(program({ oneRepMax: 5 }))).toHaveLength(1);
    expect(validateWendler(program({ week: 4, deload: false }))).toHaveLength(1);
  });
});
