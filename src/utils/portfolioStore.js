import { upload as blobUpload } from '@vercel/blob/client';

const TOKEN_KEY = 'yr_admin_token';
let detectedUploadMode = 'blob';

export function getAdminToken() {
  return sessionStorage.getItem(TOKEN_KEY) || '';
}

export function setAdminToken(token) {
  if (token) sessionStorage.setItem(TOKEN_KEY, token);
  else sessionStorage.removeItem(TOKEN_KEY);
}

function authHeaders(extra = {}) {
  const token = getAdminToken();
  return token ? { Authorization: `Bearer ${token}`, ...extra } : { ...extra };
}

async function parseResponse(res) {
  const text = await res.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = {};
  }
  if (!res.ok) {
    if (res.status === 401) setAdminToken('');
    throw new Error(json.error || `Request failed (${res.status})`);
  }
  return json;
}

/* Local FormData upload with live percentage progress */
function uploadFormData(method, url, formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    const token = getAdminToken();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && typeof onProgress === 'function') {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };

    xhr.onload = () => {
      let json = {};
      try {
        json = xhr.responseText ? JSON.parse(xhr.responseText) : {};
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(json);
      } else {
        if (xhr.status === 401) setAdminToken('');
        reject(new Error(json.error || `Upload failed (${xhr.status})`));
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading.'));
    xhr.send(formData);
  });
}

/* Direct-to-Vercel-Blob streaming upload (supports huge videos — no 4.5MB API limit) */
async function uploadToVercelBlob(file, folder, onProgress) {
  const safeName = (file.name || 'media').replace(/[^a-zA-Z0-9._-]/g, '_');
  const pathname = `${folder}/${Date.now()}_${safeName}`;
  const result = await blobUpload(pathname, file, {
    access: 'public',
    handleUploadUrl: '/api/admin/upload',
    multipart: file.size > 5 * 1024 * 1024,
    clientPayload: JSON.stringify({ token: getAdminToken() }),
    onUploadProgress: (evt) => {
      if (typeof onProgress === 'function' && typeof evt?.percentage === 'number') {
        onProgress(Math.round(evt.percentage));
      }
    },
  });
  return result.url;
}

/* Generate a crisp JPEG thumbnail from a video file before upload */
export function captureVideoPoster(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';

    const cleanup = () => {
      URL.revokeObjectURL(url);
      video.removeAttribute('src');
      video.load();
    };

    const fail = () => {
      cleanup();
      resolve(null);
    };

    const timer = setTimeout(fail, 6000);

    video.onloadeddata = () => {
      const targetTime = isFinite(video.duration) && video.duration > 1 ? 0.5 : 0;
      try {
        video.currentTime = targetTime;
      } catch {
        drawFrame();
      }
    };

    const drawFrame = () => {
      clearTimeout(timer);
      try {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (!vw || !vh) {
          fail();
          return;
        }
        const maxW = 960;
        const scale = vw > maxW ? maxW / vw : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(vw * scale));
        canvas.height = Math.max(1, Math.round(vh * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          fail();
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            cleanup();
            if (!blob) {
              resolve(null);
              return;
            }
            resolve(new File([blob], 'poster.jpg', { type: 'image/jpeg' }));
          },
          'image/jpeg',
          0.86
        );
      } catch {
        fail();
      }
    };

    video.onseeked = drawFrame;
    video.onerror = fail;
    video.src = url;
  });
}

/* ── PUBLIC PORTFOLIO FETCH ── */
export async function fetchPortfolio(fallbackProfile) {
  try {
    const res = await fetch('/api/portfolio', { cache: 'no-store' });
    const data = await parseResponse(res);
    if (data.uploadMode === 'local' || data.uploadMode === 'blob') {
      detectedUploadMode = data.uploadMode;
    }
    return {
      works: Array.isArray(data.works) ? data.works : [],
      profile: { ...fallbackProfile, ...(data.profile || {}) },
    };
  } catch {
    return { works: [], profile: { ...fallbackProfile } };
  }
}

/* ── ADMIN AUTH ── */
export async function loginAdmin(password) {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  const data = await parseResponse(res);
  setAdminToken(data.token);
  return true;
}

export async function checkAdminSession() {
  if (!getAdminToken()) return false;
  try {
    const res = await fetch('/api/admin/session', {
      headers: authHeaders(),
      cache: 'no-store',
    });
    if (!res.ok) {
      setAdminToken('');
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function updateAdminPassword(currentPassword, newPassword) {
  const res = await fetch('/api/admin/password', {
    method: 'PUT',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const data = await parseResponse(res);
  if (data.token) setAdminToken(data.token);
  return data;
}

/* ── ADMIN WORKS ── */
export async function addWorkItem(
  {
    title,
    place,
    category,
    year,
    note,
    featured,
    mediaType,
    file,
    posterFile,
    remoteUrl,
    remotePosterUrl,
  },
  onProgress
) {
  if (detectedUploadMode === 'blob') {
    let mediaUrl = '';
    let posterUrl = '';
    let resolvedType = mediaType || 'image';

    if (file) {
      resolvedType = file.type.startsWith('video/') ? 'video' : 'image';
      mediaUrl = await uploadToVercelBlob(file, 'works', onProgress);

      let effectivePoster = posterFile || null;
      if (!effectivePoster && resolvedType === 'video') {
        effectivePoster = await captureVideoPoster(file);
      }
      if (effectivePoster) {
        posterUrl = await uploadToVercelBlob(effectivePoster, 'posters');
      }
    } else if (posterFile) {
      posterUrl = await uploadToVercelBlob(posterFile, 'posters', onProgress);
    }

    const res = await fetch('/api/admin/works', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        title: title.trim(),
        place: place.trim(),
        category: category || 'Cinema & Docs',
        year: year.trim(),
        note: note.trim(),
        featured: Boolean(featured),
        mediaType: resolvedType,
        mediaUrl,
        posterUrl,
        remoteUrl: mediaUrl ? '' : (remoteUrl || '').trim(),
        remotePosterUrl: posterUrl ? '' : (remotePosterUrl || '').trim(),
      }),
    });
    return parseResponse(res);
  }

  /* Local Express disk server path */
  const fd = new FormData();
  fd.append('title', title.trim());
  fd.append('place', place.trim());
  fd.append('category', category || 'Cinema & Docs');
  fd.append('year', year.trim());
  fd.append('note', note.trim());
  fd.append('featured', String(Boolean(featured)));
  fd.append('mediaType', mediaType || 'image');

  if (file) {
    fd.append('file', file);
    let effectivePoster = posterFile || null;
    if (!effectivePoster && file.type.startsWith('video/')) {
      effectivePoster = await captureVideoPoster(file);
    }
    if (effectivePoster) fd.append('poster', effectivePoster);
  } else {
    if (remoteUrl) fd.append('remoteUrl', remoteUrl.trim());
    if (posterFile) fd.append('poster', posterFile);
    else if (remotePosterUrl) fd.append('remotePosterUrl', remotePosterUrl.trim());
  }

  return uploadFormData('POST', '/api/admin/works', fd, onProgress);
}

export async function updateWorkItem(id, patch, newFile, newPosterFile, onProgress) {
  if (detectedUploadMode === 'blob') {
    const payload = { ...patch, id };

    if (newFile) {
      payload.mediaType = newFile.type.startsWith('video/') ? 'video' : 'image';
      payload.mediaUrl = await uploadToVercelBlob(newFile, 'works', onProgress);
      if (!newPosterFile && payload.mediaType === 'video') {
        const autoPoster = await captureVideoPoster(newFile);
        if (autoPoster) newPosterFile = autoPoster;
      }
    }
    if (newPosterFile) {
      payload.posterUrl = await uploadToVercelBlob(newPosterFile, 'posters');
    }

    const res = await fetch(`/api/admin/works?id=${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return parseResponse(res);
  }

  const fd = new FormData();
  if (patch.title !== undefined) fd.append('title', patch.title);
  if (patch.place !== undefined) fd.append('place', patch.place);
  if (patch.category !== undefined) fd.append('category', patch.category);
  if (patch.year !== undefined) fd.append('year', patch.year);
  if (patch.note !== undefined) fd.append('note', patch.note);
  if (patch.featured !== undefined) fd.append('featured', String(Boolean(patch.featured)));
  if (patch.mediaType !== undefined) fd.append('mediaType', patch.mediaType);
  if (patch.remoteUrl !== undefined) fd.append('remoteUrl', patch.remoteUrl);
  if (patch.remotePosterUrl !== undefined) fd.append('remotePosterUrl', patch.remotePosterUrl);

  if (newFile) {
    fd.append('file', newFile);
    if (!newPosterFile && newFile.type.startsWith('video/')) {
      const autoPoster = await captureVideoPoster(newFile);
      if (autoPoster) newPosterFile = autoPoster;
    }
  }
  if (newPosterFile) {
    fd.append('poster', newPosterFile);
  }

  return uploadFormData('PATCH', `/api/admin/works?id=${encodeURIComponent(id)}`, fd, onProgress);
}

export async function deleteWorkItem(id) {
  const res = await fetch(`/api/admin/works?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  return parseResponse(res);
}

export async function reorderWorks(orderedIds) {
  const res = await fetch('/api/admin/reorder', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ orderedIds }),
  });
  return parseResponse(res);
}

/* ── ADMIN PROFILE ── */
export async function saveProfile(profileData, portraitFile, removePortrait = false) {
  if (detectedUploadMode === 'blob') {
    const payload = {
      name: profileData.name || '',
      role: profileData.role || '',
      location: profileData.location || '',
      phone: profileData.phone || '',
      email: profileData.email || '',
      intro: profileData.intro || '',
      bio1: profileData.bio1 || '',
      bio2: profileData.bio2 || '',
      removePortrait,
    };

    if (portraitFile) {
      payload.portraitUrl = await uploadToVercelBlob(portraitFile, 'profile');
    }

    const res = await fetch('/api/admin/profile', {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return parseResponse(res);
  }

  const fd = new FormData();
  fd.append('name', profileData.name || '');
  fd.append('role', profileData.role || '');
  fd.append('location', profileData.location || '');
  fd.append('phone', profileData.phone || '');
  fd.append('email', profileData.email || '');
  fd.append('intro', profileData.intro || '');
  fd.append('bio1', profileData.bio1 || '');
  fd.append('bio2', profileData.bio2 || '');
  if (removePortrait) fd.append('removePortrait', 'true');
  if (portraitFile) fd.append('portrait', portraitFile);

  return uploadFormData('PUT', '/api/admin/profile', fd);
}
