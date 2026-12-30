// 合成した写真 200 枚のうち、3 組目の 50 枚（中身は scan200.mjs）
import test from 'node:test';
import assert from 'node:assert/strict';
import { run } from './scan200.mjs';
run(101,50,test,assert);
