import React, { useEffect, useRef, useState } from 'react';
import { WORK_CATEGORIES } from '../data/portfolio';
import {
  addWorkItem,
  checkAdminSession,
  deleteWorkItem,
  getAdminToken,
  loginAdmin,
  reorderWorks,
  saveProfile,
  setAdminToken,
  updateAdminPassword,
  updateWorkItem,
} from '../utils/portfolioStore';

const ADMIN_CATEGORIES = WORK_CATEGORIES.filter((c) => c !== 'All');

function formatBytes(bytes) {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export default function AdminPage({
  open,
  works,
  profile,
  onReloadData,
  onNavigate,
}) {
  const pageRef = useRef(null);
  const fileInputRef = useRef(null);
  const posterInputRef = useRef(null);
  const portraitInputRef = useRef(null);

  const [authed, setAuthed] = useState(() => Boolean(getAdminToken()));
  const [passInput, setPassInput] = useState('');
  const [authErr, setAuthErr] = useState('');
  const [checking, setChecking] = useState(false);

  const [tab, setTab] = useState('works');

  /* Work form state */
  const [editingId, setEditingId] = useState(null);
  const [title, setTitle] = useState('');
  const [place, setPlace] = useState('');
  const [category, setCategory] = useState(ADMIN_CATEGORIES[0]);
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [note, setNote] = useState('');
  const [featured, setFeatured] = useState(true);
  const [sourceMode, setSourceMode] = useState('upload');
  const [mediaType, setMediaType] = useState('image');
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [posterFile, setPosterFile] = useState(null);
  const [remoteUrl, setRemoteUrl] = useState('');
  const [remotePosterUrl, setRemotePosterUrl] = useState('');
  const [savingWork, setSavingWork] = useState(false);
  const [workStatus, setWorkStatus] = useState('');
  const [dragOver, setDragOver] = useState(false);

  /* Profile form state */
  const [profForm, setProfForm] = useState(profile);
  const [portraitFile, setPortraitFile] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileStatus, setProfileStatus] = useState('');

  /* Password change state */
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [passMsg, setPassMsg] = useState('');

  useEffect(() => {
    setProfForm(profile);
  }, [profile]);

  useEffect(() => {
    if (open) {
      if (pageRef.current) pageRef.current.scrollTop = 0;
      checkAdminSession().then((ok) => setAuthed(ok));
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthErr('');
    setChecking(true);
    try {
      await loginAdmin(passInput);
      setAuthed(true);
      setPassInput('');
    } catch (err) {
      setAuthErr(err?.message || 'Incorrect password.');
    } finally {
      setChecking(false);
    }
  };

  const handleLogout = () => {
    setAdminToken('');
    setAuthed(false);
  };

  const resetWorkForm = () => {
    setEditingId(null);
    setTitle('');
    setPlace('');
    setCategory(ADMIN_CATEGORIES[0]);
    setYear(String(new Date().getFullYear()));
    setNote('');
    setFeatured(true);
    setSourceMode('upload');
    setMediaType('image');
    setSelectedFile(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl('');
    setPosterFile(null);
    setRemoteUrl('');
    setRemotePosterUrl('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (posterInputRef.current) posterInputRef.current.value = '';
  };

  const handleFilePick = (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
      setWorkStatus('Please select an image or video file.');
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setMediaType(file.type.startsWith('video/') ? 'video' : 'image');
    setPreviewUrl(URL.createObjectURL(file));
    if (!title) {
      const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      setTitle(cleanName);
    }
    setWorkStatus('');
  };

  const handleSaveWork = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      setWorkStatus('Please enter a project title.');
      return;
    }

    if (!editingId) {
      if (sourceMode === 'upload' && !selectedFile) {
        setWorkStatus('Please choose an image or video file.');
        return;
      }
      if (sourceMode === 'url' && !remoteUrl.trim()) {
        setWorkStatus('Please paste a direct image or video URL.');
        return;
      }
    }

    setSavingWork(true);
    setWorkStatus('Preparing upload...');
    const onProgress = (pct) => {
      setWorkStatus(pct < 100 ? `Uploading ${pct}%...` : 'Finalizing...');
    };

    try {
      if (editingId) {
        await updateWorkItem(
          editingId,
          {
            title: title.trim(),
            place: place.trim(),
            category,
            year: year.trim(),
            note: note.trim(),
            featured,
            mediaType,
            ...(sourceMode === 'url'
              ? { remoteUrl: remoteUrl.trim(), remotePosterUrl: remotePosterUrl.trim() }
              : {}),
          },
          sourceMode === 'upload' ? selectedFile : null,
          posterFile,
          onProgress
        );
        setWorkStatus('Project updated live.');
      } else {
        await addWorkItem(
          {
            title,
            place,
            category,
            year,
            note,
            featured,
            mediaType,
            file: sourceMode === 'upload' ? selectedFile : null,
            posterFile,
            remoteUrl: sourceMode === 'url' ? remoteUrl : '',
            remotePosterUrl: sourceMode === 'url' ? remotePosterUrl : '',
          },
          onProgress
        );
        setWorkStatus('Project published live.');
      }
      resetWorkForm();
      await onReloadData();
    } catch (err) {
      setWorkStatus(`Error: ${err?.message || 'Could not save project.'}`);
      if (!getAdminToken()) setAuthed(false);
    } finally {
      setSavingWork(false);
    }
  };

  const startEdit = (item) => {
    resetWorkForm();
    setEditingId(item.id);
    setTitle(item.title || '');
    setPlace(item.place || '');
    setCategory(item.category || ADMIN_CATEGORIES[0]);
    setYear(item.year || '');
    setNote(item.note || '');
    setFeatured(Boolean(item.featured));
    setMediaType(item.mediaType || 'image');
    if (item.remoteUrl && !item.mediaFile) {
      setSourceMode('url');
      setRemoteUrl(item.remoteUrl);
      setRemotePosterUrl(item.remotePosterUrl || '');
    } else {
      setSourceMode('upload');
    }
    setWorkStatus(`Editing "${item.title}" — upload a new file only if replacing media.`);
    if (pageRef.current) pageRef.current.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleFeatured = async (item) => {
    try {
      await updateWorkItem(item.id, { featured: !item.featured }, null, null);
      await onReloadData();
    } catch (err) {
      setWorkStatus(err?.message || 'Update failed.');
      if (!getAdminToken()) setAuthed(false);
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete "${item.title}"?`)) return;
    try {
      await deleteWorkItem(item.id);
      if (editingId === item.id) resetWorkForm();
      await onReloadData();
    } catch (err) {
      setWorkStatus(err?.message || 'Delete failed.');
      if (!getAdminToken()) setAuthed(false);
    }
  };

  const handleMove = async (index, dir) => {
    const target = index + dir;
    if (target < 0 || target >= works.length) return;
    const ids = works.map((w) => w.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(target, 0, moved);
    try {
      await reorderWorks(ids);
      await onReloadData();
    } catch (err) {
      setWorkStatus(err?.message || 'Reorder failed.');
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileStatus('');
    try {
      await saveProfile(profForm, portraitFile, false);
      setPortraitFile(null);
      if (portraitInputRef.current) portraitInputRef.current.value = '';
      await onReloadData();
      setProfileStatus('Profile saved live.');
    } catch (err) {
      setProfileStatus(err?.message || 'Could not save profile.');
      if (!getAdminToken()) setAuthed(false);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleRemovePortrait = async () => {
    try {
      await saveProfile(profForm, null, true);
      await onReloadData();
      setProfileStatus('Portrait removed.');
    } catch (err) {
      setProfileStatus(err?.message || 'Could not remove portrait.');
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPassMsg('');
    if (newPass.length < 6) {
      setPassMsg('New password must be at least 6 characters.');
      return;
    }
    if (newPass !== confirmPass) {
      setPassMsg('Passwords do not match.');
      return;
    }
    try {
      await updateAdminPassword(curPass, newPass);
      setCurPass('');
      setNewPass('');
      setConfirmPass('');
      setPassMsg('Password updated successfully.');
    } catch (err) {
      setPassMsg(err?.message || 'Could not update password.');
    }
  };

  const featuredCount = works.filter((w) => w.featured).length;

  return (
    <main id="admin-page" ref={pageRef} aria-hidden={!open}>
      <div className="page-shell">
        {!authed ? (
          <div className="admin-login-wrap">
            <div className="admin-login-box">
              <div className="page-kicker">Restricted Access</div>
              <h1 className="page-title" style={{ fontSize: 'clamp(28px, 4vw, 44px)' }}>
                Admin
              </h1>
              <p className="admin-sub">
                Sign in to manage Yousef Rashed’s featured cinema reels, work archive, and profile.
              </p>

              <form className="inquiry-form" onSubmit={handleLogin}>
                <div className="field">
                  <label htmlFor="admin-pass">Password</label>
                  <input
                    id="admin-pass"
                    type="password"
                    autoFocus={open}
                    required
                    placeholder="Enter admin password"
                    value={passInput}
                    onChange={(e) => setPassInput(e.target.value)}
                  />
                </div>
                {authErr && <div className="admin-error">{authErr}</div>}
                <div className="submit-row">
                  <button className="submit-btn" type="submit" disabled={checking}>
                    {checking ? 'Verifying...' : 'Unlock Admin'}
                  </button>
                  <button
                    className="back-btn"
                    type="button"
                    onClick={() => onNavigate('cinema')}
                  >
                    ← Back to Site
                  </button>
                </div>
              </form>
            </div>
          </div>
        ) : (
          <>
            <div className="page-top">
              <div>
                <div className="page-kicker">
                  Live File Studio · {works.length} Total · {featuredCount} Featured on Home
                </div>
                <h1 className="page-title">Admin</h1>
              </div>
              <div className="admin-top-actions">
                <button className="back-btn" type="button" onClick={() => onNavigate('cinema')}>
                  View Site
                </button>
                <button className="back-btn" type="button" onClick={handleLogout}>
                  Lock / Sign Out
                </button>
              </div>
            </div>

            <div className="admin-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'works'}
                className={tab === 'works' ? 'pill active' : 'pill'}
                onClick={() => setTab('works')}
              >
                Works ({works.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'profile'}
                className={tab === 'profile' ? 'pill active' : 'pill'}
                onClick={() => setTab('profile')}
              >
                About &amp; Contact
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'security'}
                className={tab === 'security' ? 'pill active' : 'pill'}
                onClick={() => setTab('security')}
              >
                Password
              </button>
            </div>

            {tab === 'works' && (
              <div className="admin-works-layout">
                {/* ADD / EDIT FORM */}
                <section className="admin-panel">
                  <div className="admin-panel-head">
                    <h2>{editingId ? 'Edit Project' : 'Add New Project'}</h2>
                    {editingId && (
                      <button type="button" className="copy-btn" onClick={resetWorkForm}>
                        Cancel Edit
                      </button>
                    )}
                  </div>

                  <form className="inquiry-form" onSubmit={handleSaveWork}>
                    <div className="field">
                      <label>Media Source</label>
                      <div className="pills">
                        <button
                          type="button"
                          className={sourceMode === 'upload' ? 'pill active' : 'pill'}
                          onClick={() => setSourceMode('upload')}
                        >
                          Upload File (Any Size)
                        </button>
                        <button
                          type="button"
                          className={sourceMode === 'url' ? 'pill active' : 'pill'}
                          onClick={() => setSourceMode('url')}
                        >
                          Direct URL
                        </button>
                      </div>
                    </div>

                    {sourceMode === 'upload' ? (
                      <>
                        <div
                          className={dragOver ? 'dropzone over' : 'dropzone'}
                          onDragOver={(e) => {
                            e.preventDefault();
                            setDragOver(true);
                          }}
                          onDragLeave={() => setDragOver(false)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setDragOver(false);
                            handleFilePick(e.dataTransfer.files?.[0]);
                          }}
                          onClick={() => fileInputRef.current?.click()}
                        >
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*,video/*"
                            hidden
                            onChange={(e) => handleFilePick(e.target.files?.[0])}
                          />
                          {selectedFile ? (
                            <div className="dropzone-selected">
                              <div className="dropzone-preview">
                                {mediaType === 'video' ? (
                                  <video src={previewUrl} muted playsInline preload="metadata" />
                                ) : (
                                  <img src={previewUrl} alt="Preview" />
                                )}
                              </div>
                              <div>
                                <strong>{selectedFile.name}</strong>
                                <span>
                                  {mediaType.toUpperCase()} · {formatBytes(selectedFile.size)}
                                </span>
                                <span className="dropzone-hint">Click or drop to replace</span>
                              </div>
                            </div>
                          ) : (
                            <div className="dropzone-empty">
                              <strong>Drop Image or Video Here</strong>
                              <span>
                                Any file size &amp; aspect ratio (MP4, MOV, WebM, PNG, JPG, WebP)
                              </span>
                            </div>
                          )}
                        </div>

                        {mediaType === 'video' && (
                          <div className="field">
                            <label htmlFor="poster-file">
                              Optional Custom Thumbnail (auto-generated from video if empty)
                            </label>
                            <input
                              id="poster-file"
                              ref={posterInputRef}
                              type="file"
                              accept="image/*"
                              onChange={(e) => setPosterFile(e.target.files?.[0] || null)}
                            />
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="field">
                          <label>Media Type</label>
                          <div className="pills">
                            <button
                              type="button"
                              className={mediaType === 'image' ? 'pill active' : 'pill'}
                              onClick={() => setMediaType('image')}
                            >
                              Image
                            </button>
                            <button
                              type="button"
                              className={mediaType === 'video' ? 'pill active' : 'pill'}
                              onClick={() => setMediaType('video')}
                            >
                              Video
                            </button>
                          </div>
                        </div>
                        <div className="field">
                          <label htmlFor="remote-url">Direct Media URL</label>
                          <input
                            id="remote-url"
                            type="url"
                            placeholder="https://.../project.mp4 or .jpg"
                            value={remoteUrl}
                            onChange={(e) => setRemoteUrl(e.target.value)}
                          />
                        </div>
                        {mediaType === 'video' && (
                          <div className="field">
                            <label htmlFor="remote-poster">Optional Poster Image URL</label>
                            <input
                              id="remote-poster"
                              type="url"
                              placeholder="https://.../thumbnail.jpg"
                              value={remotePosterUrl}
                              onChange={(e) => setRemotePosterUrl(e.target.value)}
                            />
                          </div>
                        )}
                      </>
                    )}

                    <div className="form-row">
                      <div className="field">
                        <label htmlFor="w-title">Title</label>
                        <input
                          id="w-title"
                          type="text"
                          required
                          placeholder="Project title"
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="w-year">Year</label>
                        <input
                          id="w-year"
                          type="text"
                          placeholder="2026"
                          value={year}
                          onChange={(e) => setYear(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="form-row">
                      <div className="field">
                        <label htmlFor="w-place">Client / Format / Color Note</label>
                        <input
                          id="w-place"
                          type="text"
                          placeholder="e.g. Commercial · ARRI LogC4"
                          value={place}
                          onChange={(e) => setPlace(e.target.value)}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="w-cat">Category</label>
                        <select
                          id="w-cat"
                          value={category}
                          onChange={(e) => setCategory(e.target.value)}
                        >
                          {ADMIN_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="field">
                      <label htmlFor="w-note">Description / Grading Notes</label>
                      <textarea
                        id="w-note"
                        placeholder="Optional notes about the project or color grade..."
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                      />
                    </div>

                    <label className="admin-check">
                      <input
                        type="checkbox"
                        checked={featured}
                        onChange={(e) => setFeatured(e.target.checked)}
                      />
                      <span>
                        <strong>Feature on Home Cinema Screen</strong>
                        <small>
                          Checked = appears on Home Cinema Screen &amp; 35mm strip + Work page.
                          Unchecked = appears on Work page only.
                        </small>
                      </span>
                    </label>

                    {workStatus && <div className="admin-status">{workStatus}</div>}

                    <div className="submit-row">
                      <button className="submit-btn" type="submit" disabled={savingWork}>
                        {savingWork
                          ? 'Uploading...'
                          : editingId
                          ? 'Save Changes'
                          : 'Publish Project'}
                      </button>
                    </div>
                  </form>
                </section>

                {/* EXISTING WORKS LIST */}
                <section className="admin-panel">
                  <div className="admin-panel-head">
                    <h2>Published Projects ({works.length})</h2>
                  </div>

                  {works.length === 0 ? (
                    <div className="admin-empty">
                      No projects yet. Upload your first image or video on the left — mark your
                      best pieces as <strong>Featured</strong> to project them on the Home Cinema
                      Screen.
                    </div>
                  ) : (
                    <div className="admin-list">
                      {works.map((item, idx) => (
                        <div className="admin-item" key={item.id}>
                          <div className="admin-thumb">
                            {item.poster ? (
                              <img src={item.poster} alt={item.title} />
                            ) : item.mediaType === 'video' ? (
                              <video src={item.src} muted playsInline preload="metadata" />
                            ) : (
                              <img src={item.src} alt={item.title} />
                            )}
                            <span className="admin-thumb-type">
                              {item.mediaType === 'video' ? 'VID' : 'IMG'}
                            </span>
                          </div>

                          <div className="admin-item-info">
                            <strong>{item.title}</strong>
                            <span>
                              {[item.category, item.year, item.place].filter(Boolean).join(' · ')}
                            </span>
                          </div>

                          <div className="admin-item-actions">
                            <button
                              type="button"
                              className={item.featured ? 'pill active' : 'pill'}
                              onClick={() => handleToggleFeatured(item)}
                              title="Toggle Home Cinema Featured"
                            >
                              {item.featured ? '★ Featured' : '☆ Feature'}
                            </button>
                            <button
                              type="button"
                              className="copy-btn"
                              disabled={idx === 0}
                              onClick={() => handleMove(idx, -1)}
                              aria-label="Move up"
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              className="copy-btn"
                              disabled={idx === works.length - 1}
                              onClick={() => handleMove(idx, 1)}
                              aria-label="Move down"
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              className="copy-btn"
                              onClick={() => startEdit(item)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="copy-btn admin-del"
                              onClick={() => handleDelete(item)}
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {tab === 'profile' && (
              <section className="admin-panel" style={{ maxWidth: 760 }}>
                <div className="admin-panel-head">
                  <h2>About Me &amp; Contact Information</h2>
                </div>
                <form className="inquiry-form" onSubmit={handleSaveProfile}>
                  <div className="form-row">
                    <div className="field">
                      <label htmlFor="p-name">Name</label>
                      <input
                        id="p-name"
                        type="text"
                        value={profForm.name || ''}
                        onChange={(e) => setProfForm({ ...profForm, name: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="p-role">Title / Role</label>
                      <input
                        id="p-role"
                        type="text"
                        value={profForm.role || ''}
                        onChange={(e) => setProfForm({ ...profForm, role: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="form-row">
                    <div className="field">
                      <label htmlFor="p-loc">Location</label>
                      <input
                        id="p-loc"
                        type="text"
                        value={profForm.location || ''}
                        onChange={(e) => setProfForm({ ...profForm, location: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="p-phone">Phone</label>
                      <input
                        id="p-phone"
                        type="text"
                        value={profForm.phone || ''}
                        onChange={(e) => setProfForm({ ...profForm, phone: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="field">
                    <label htmlFor="p-email">Email</label>
                    <input
                      id="p-email"
                      type="email"
                      value={profForm.email || ''}
                      onChange={(e) => setProfForm({ ...profForm, email: e.target.value })}
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="p-intro">About Intro Line</label>
                    <input
                      id="p-intro"
                      type="text"
                      value={profForm.intro || ''}
                      onChange={(e) => setProfForm({ ...profForm, intro: e.target.value })}
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="p-bio1">About Paragraph 1</label>
                    <textarea
                      id="p-bio1"
                      value={profForm.bio1 || ''}
                      onChange={(e) => setProfForm({ ...profForm, bio1: e.target.value })}
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="p-bio2">About Paragraph 2</label>
                    <textarea
                      id="p-bio2"
                      value={profForm.bio2 || ''}
                      onChange={(e) => setProfForm({ ...profForm, bio2: e.target.value })}
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="p-portrait">Portrait Photo (About Me page)</label>
                    <input
                      id="p-portrait"
                      ref={portraitInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => setPortraitFile(e.target.files?.[0] || null)}
                    />
                    {profForm.portraitUrl && (
                      <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 14 }}>
                        <img
                          src={profForm.portraitUrl}
                          alt="Current portrait"
                          style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 3 }}
                        />
                        <button
                          type="button"
                          className="copy-btn admin-del"
                          onClick={handleRemovePortrait}
                        >
                          Remove Portrait
                        </button>
                      </div>
                    )}
                  </div>

                  {profileStatus && <div className="admin-status">{profileStatus}</div>}

                  <div className="submit-row">
                    <button className="submit-btn" type="submit" disabled={savingProfile}>
                      {savingProfile ? 'Saving...' : 'Save Profile'}
                    </button>
                  </div>
                </form>
              </section>
            )}

            {tab === 'security' && (
              <section className="admin-panel" style={{ maxWidth: 520 }}>
                <div className="admin-panel-head">
                  <h2>Change Admin Password</h2>
                </div>
                <form className="inquiry-form" onSubmit={handleChangePassword}>
                  <div className="field">
                    <label htmlFor="cur-pass">Current Password</label>
                    <input
                      id="cur-pass"
                      type="password"
                      required
                      value={curPass}
                      onChange={(e) => setCurPass(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="new-pass">New Password</label>
                    <input
                      id="new-pass"
                      type="password"
                      required
                      minLength={6}
                      value={newPass}
                      onChange={(e) => setNewPass(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="conf-pass">Confirm New Password</label>
                    <input
                      id="conf-pass"
                      type="password"
                      required
                      minLength={6}
                      value={confirmPass}
                      onChange={(e) => setConfirmPass(e.target.value)}
                    />
                  </div>
                  {passMsg && <div className="admin-status">{passMsg}</div>}
                  <div className="submit-row">
                    <button className="submit-btn" type="submit">
                      Update Password
                    </button>
                  </div>
                </form>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
