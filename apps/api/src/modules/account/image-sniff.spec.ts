import { sniffImage } from './image-sniff';

describe('sniffImage', () => {
  it('detects jpeg, png and webp by content', () => {
    expect(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]))?.ext).toBe('jpg');
    expect(sniffImage(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))?.ext).toBe('png');
    expect(sniffImage(Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 ')]))?.ext).toBe('webp');
  });

  it('rejects anything else, e.g. an SVG or a script renamed to .png', () => {
    expect(sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(sniffImage(Buffer.from('#!/bin/sh\nrm -rf /'))).toBeNull();
    expect(sniffImage(Buffer.alloc(0))).toBeNull();
  });
});
