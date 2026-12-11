import test from 'node:test';
import assert from 'node:assert/strict';
import {youtubeEmbedUrl} from '../src/youtubeEmbed.js';
test('privacy enhanced player uses official host, manual playback, API and origin',()=>{const url=new URL(youtubeEmbedUrl('abcdefghijk','https://example.test',42.8));assert.equal(url.origin,'https://www.youtube-nocookie.com');assert.equal(url.pathname,'/embed/abcdefghijk');assert.equal(url.searchParams.get('autoplay'),'0');assert.equal(url.searchParams.get('enablejsapi'),'1');assert.equal(url.searchParams.get('origin'),'https://example.test');assert.equal(url.searchParams.get('start'),'42')});
test('invalid embed IDs rejected and invalid progress sanitized',()=>{assert.throws(()=>youtubeEmbedUrl('../abc','https://example.test'));for(const start of [-4,NaN,Infinity])assert.equal(new URL(youtubeEmbedUrl('abcdefghijk','https://example.test',start)).searchParams.get('start'),'0')});
