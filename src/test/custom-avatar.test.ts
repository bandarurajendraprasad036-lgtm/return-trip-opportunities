// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { clearCustomAvatar, MAX_PHOTO_BYTES, photoToAvatar, saveCustomAvatar, useCustomAvatar } from '@/lib/custom-avatar';

const PHOTO = 'data:image/jpeg;base64,AAAA';

beforeEach(() => localStorage.clear());

describe('own avatar photo, kept only on this phone', () => {
  it('saves the photo, voice and name and every open card sees it', () => {
    const { result } = renderHook(() => useCustomAvatar());
    expect(result.current).toBeNull();
    act(() => { expect(saveCustomAvatar({ photo: PHOTO, voice: 'male', name: '  నాన్న  ' })).toBe(true); });
    expect(result.current).toEqual({ photo: PHOTO, voice: 'male', name: 'నాన్న' });
    act(() => clearCustomAvatar());
    expect(result.current).toBeNull();
  });

  it('ignores anything that is not a saved image', () => {
    localStorage.setItem('gayatri-custom-avatar', JSON.stringify({ photo: 'https://evil.example/x.png', voice: 'male' }));
    const { result } = renderHook(() => useCustomAvatar());
    expect(result.current).toBeNull();
  });

  it('unknown voices fall back to the female voice', () => {
    localStorage.setItem('gayatri-custom-avatar', JSON.stringify({ photo: PHOTO, voice: 'robot', name: 'అమ్మ' }));
    const { result } = renderHook(() => useCustomAvatar());
    expect(result.current?.voice).toBe('female');
  });

  it('rejects non-images and very large files before reading them', async () => {
    await expect(photoToAvatar(new File(['x'], 'notes.pdf', { type: 'application/pdf' }))).rejects.toThrow('NOT_IMAGE');
    const big = new File(['x'], 'big.jpg', { type: 'image/jpeg' });
    Object.defineProperty(big, 'size', { value: MAX_PHOTO_BYTES + 1 });
    await expect(photoToAvatar(big)).rejects.toThrow('TOO_BIG');
  });
});
