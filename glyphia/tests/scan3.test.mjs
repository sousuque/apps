// 合成した写真 200 枚のうち、4 組目の 50 枚（中身は scan200.mjs）
import test from 'node:test';
import assert from 'node:assert/strict';
import { run } from './scan200.mjs';
run(151,50,test,assert);
