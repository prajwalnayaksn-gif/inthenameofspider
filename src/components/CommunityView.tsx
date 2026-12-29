import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Award,
  Bookmark,
  Calendar,
  Edit3,
  Flag,
  Heart,
  Image as ImageIcon,
  Lock,
  MessageSquare,
  Send,
  Share2,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Video,
  X,
} from 'lucide-react';
import {
  AthleteProfile,
  AuthenticatedSession,
  CommunityPost,
  SafetyReportItem,
  SportsEvent,
  SUPPORTED_SPORTS,
  SupportedSport,
} from '../types/khelvexa';
import { compressImageFileToDataUrl, sanitizeExternalUrl } from '../services/platformService';
import { ResilientImage, UserAvatar } from './BrandMark';

interface CommunityViewProps {
  posts: CommunityPost[];
  activeAthlete: AthleteProfile;
  events?: SportsEvent[];
  session: AuthenticatedSession | null;
  blockedUids?: string[];
  embedded?: boolean;
  onRequireAuth: () => void;
  onAddPost: (payload: {
    postType: CommunityPost['postType'];
    sport: SupportedSport;
    content: string;
    metricHighlight?: string;
    mediaType: 'none' | 'image' | 'video';
    mediaUrl?: string;
    linkedAchievementTitle?: string;
    linkedEventTitle?: string;
  }) => void;
  onEditPost: (
    postId: string,
    updates: {
      postType: CommunityPost['postType'];
      authorSport: SupportedSport;
      content: string;
      metricHighlight?: string;
    }
  ) => void;
  onDeletePost: (postId: string) => void;
  onToggleLike: (postId: string) => void;
  onSharePost: (postId: string) => void;
  onToggleBookmark: (postId: string) => void;
  onAddComment: (postId: string, text: string) => void;
  onReportTarget: (target: {
    targetType: SafetyReportItem['targetType'];
    targetId: string;
    targetLabel: string;
    authorUid?: string;
  }) => void;
}

const POST_TYPES: CommunityPost['postType'][] = [
  'Training Log',
  'Milestone',
  'Trial Update',
  'Achievement Share',
  'Event Participation',
  'Photo Update',
  'Training Video',
];

export function CommunityView({
  posts,
  activeAthlete,
  events = [],
  session,
  blockedUids = [],
  embedded = false,
  onRequireAuth,
  onAddPost,
  onEditPost,
  onDeletePost,
  onToggleLike,
  onSharePost,
  onToggleBookmark,
  onAddComment,
  onReportTarget,
}: CommunityViewProps) {
  const [sportFilter, setSportFilter] = useState<'All' | SupportedSport>('All');
  const [typeFilter, setTypeFilter] = useState<'All' | CommunityPost['postType']>('All');

  const [newContent, setNewContent] = useState('');
  const [newMetric, setNewMetric] = useState('');
  const [newPostType, setNewPostType] = useState<CommunityPost['postType']>('Training Log');
  const [newSport, setNewSport] = useState<SupportedSport>(session?.sport || activeAthlete.sport);
  const [mediaType, setMediaType] = useState<'none' | 'image' | 'video'>('none');
  const [mediaPreview, setMediaPreview] = useState<string>('');
  const [videoUrlDraft, setVideoUrlDraft] = useState<string>('');
  const [linkedAchievement, setLinkedAchievement] = useState<string>('');
  const [linkedEvent, setLinkedEvent] = useState<string>('');
  const [mediaError, setMediaError] = useState<string | null>(null);

  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [editMetric, setEditMetric] = useState('');
  const [editType, setEditType] = useState<CommunityPost['postType']>('Training Log');
  const [editSport, setEditSport] = useState<SupportedSport>('100m Sprint');

  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(posts[0]?.id ?? null);

  const canPublish = Boolean(
    session &&
      session.verificationStatus !== 'SUSPENDED' &&
      session.verificationStatus !== 'REJECTED' &&
      (session.role === 'athlete' ||
        session.role === 'admin' ||
        ((session.role === 'scout' || session.role === 'organiser') &&
          session.verificationStatus === 'APPROVED'))
  );

  const visiblePosts = posts.filter((post) => {
    if (post.moderationStatus === 'HIDDEN_BY_ADMIN') return false;
    if (blockedUids.includes(post.authorId)) return false;
    const matchSport = sportFilter === 'All' || post.authorSport === sportFilter;
    const matchType = typeFilter === 'All' || post.postType === typeFilter;
    return matchSport && matchType;
  });

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setMediaError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFileToDataUrl(file);
      setMediaType('image');
      setMediaPreview(compressed);
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  const handleVideoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setMediaError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      setMediaError('Please select a valid MP4, WebM, or MOV training video.');
      return;
    }
    const blobUrl = URL.createObjectURL(file);
    setMediaType('video');
    setMediaPreview(blobUrl);
    setVideoUrlDraft('');
    setNewPostType('Training Video');
  };

  const handleCreatePost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) {
      onRequireAuth();
      return;
    }
    if (!canPublish || !newContent.trim()) return;

    let finalMediaUrl: string | undefined;
    if (mediaType === 'image' && mediaPreview) {
      finalMediaUrl = mediaPreview;
    } else if (mediaType === 'video') {
      finalMediaUrl = sanitizeExternalUrl(videoUrlDraft) || mediaPreview || undefined;
    }

    onAddPost({
      postType: newPostType,
      sport: newSport,
      content: newContent.trim(),
      metricHighlight: newMetric.trim() || undefined,
      mediaType: finalMediaUrl ? mediaType : 'none',
      mediaUrl: finalMediaUrl,
      linkedAchievementTitle: linkedAchievement || undefined,
      linkedEventTitle: linkedEvent || undefined,
    });

    setNewContent('');
    setNewMetric('');
    setMediaType('none');
    setMediaPreview('');
    setVideoUrlDraft('');
    setLinkedAchievement('');
    setLinkedEvent('');
  };

  const handleStartEdit = (post: CommunityPost) => {
    setEditingPostId(post.id);
    setEditContent(post.content);
    setEditMetric(post.metricHighlight || '');
    setEditType(post.postType);
    setEditSport(post.authorSport);
  };

  const handleSaveEdit = (postId: string) => {
    if (!editContent.trim()) return;
    onEditPost(postId, {
      postType: editType,
      authorSport: editSport,
      content: editContent.trim(),
      metricHighlight: editMetric.trim() || undefined,
    });
    setEditingPostId(null);
  };

  const handleCommentSubmit = (postId: string, e: React.FormEvent) => {
    e.preventDefault();
    if (!session) {
      onRequireAuth();
      return;
    }
    const text = (commentDrafts[postId] ?? '').trim();
    if (!text) return;
    onAddComment(postId, text);
    setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
  };

  return (
    <div
      className={
        embedded
          ? 'space-y-6'
          : 'max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-10 pb-24 md:pb-16'
      }
    >
      {!embedded && (
        <div className="mb-8">
          <p className="text-xs font-bold tracking-[0.18em] text-[#4A6B00] dark:text-[#C6FF32] mb-2">
            ATHLETE NETWORK &amp; SPORTS COMMUNITY
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-[#111615] dark:text-[#F5F7F4]">
            COMMUNITY TRAINING LOGS &amp; MILESTONES
          </h1>
          <p className="text-sm sm:text-base text-[#4D5954] dark:text-[#9BA5A1] mt-2 max-w-2xl">
            Publish training footage, verified performance breakthroughs, medal highlights, and
            upcoming trial commitments across all 20 athletics disciplines.
          </p>
        </div>
      )}

      <div className={embedded ? 'grid lg:grid-cols-12 gap-6 items-start' : 'grid lg:grid-cols-12 gap-8 items-start'}>
        {/* Left Column: Rich LinkedIn-Inspired Composer + Filters */}
        <div className="lg:col-span-5 space-y-5">
          <form
            onSubmit={handleCreatePost}
            className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <UserAvatar
                  src={
                    session?.photoUrl ||
                    (session?.role === 'athlete' && activeAthlete.id === session.uid
                      ? activeAthlete.avatarUrl
                      : undefined)
                  }
                  name={session?.displayName || activeAthlete.name}
                  className="w-10 h-10 rounded-xl shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4] truncate">
                    {session ? `Post as ${session.displayName}` : 'Share with Khelvexa Community'}
                  </div>
                  <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1] capitalize">
                    {session
                      ? `${session.role} · ${session.sport || activeAthlete.sport} · ${session.city || activeAthlete.city}`
                      : 'Sign in required to publish updates'}
                  </div>
                </div>
              </div>
            </div>

            {!session && (
              <div className="p-3.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] flex items-center justify-between gap-3">
                <span className="text-xs text-[#4D5954] dark:text-[#9BA5A1]">
                  Sign in as an Athlete, Verified Scout, or Organiser to post.
                </span>
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="px-3 py-1.5 rounded-lg bg-[#C6FF32] text-[#080C0D] text-xs font-bold whitespace-nowrap shrink-0"
                >
                  Log In
                </button>
              </div>
            )}

            {session && !canPublish && (
              <div className="p-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 flex items-start gap-2.5 text-xs text-[#111615] dark:text-[#F5F7F4]">
                <Lock className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <span>
                  Publishing permissions unlock once your {session.role} verification status is
                  approved by an Administrator.
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <select
                value={newPostType}
                onChange={(e) => setNewPostType(e.target.value as CommunityPost['postType'])}
                aria-label="Post type"
                className="px-3 py-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs font-medium text-[#111615] dark:text-[#F5F7F4]"
              >
                {POST_TYPES.map((pt) => (
                  <option key={pt} value={pt}>
                    {pt}
                  </option>
                ))}
              </select>
              <select
                value={newSport}
                onChange={(e) => setNewSport(e.target.value as SupportedSport)}
                aria-label="Post sport"
                className="px-3 py-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs font-medium text-[#111615] dark:text-[#F5F7F4]"
              >
                {SUPPORTED_SPORTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <textarea
              rows={3}
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="Share training splits, competition outcomes, sprint drills, or upcoming trial goals..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-sm text-[#111615] dark:text-[#F5F7F4] placeholder:text-[#4D5954] dark:placeholder:text-[#9BA5A1] focus:outline-none focus:border-[#4A6B00] dark:focus:border-[#C6FF32]"
            />

            <input
              type="text"
              value={newMetric}
              onChange={(e) => setNewMetric(e.target.value)}
              placeholder="Performance update highlight (e.g. 400m · 51.18 s PB)"
              className="w-full px-3.5 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs font-mono-tabular text-[#111615] dark:text-[#F5F7F4]"
            />

            {/* Link Achievement or Event Participation */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={linkedAchievement}
                onChange={(e) => setLinkedAchievement(e.target.value)}
                aria-label="Link achievement"
                className="px-3 py-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs text-[#111615] dark:text-[#F5F7F4]"
              >
                <option value="">Attach Achievement (Optional)</option>
                {activeAthlete.achievements.map((ach) => (
                  <option key={ach.id} value={`${ach.title} · ${ach.medal}`}>
                    {ach.title} ({ach.medal})
                  </option>
                ))}
              </select>

              <select
                value={linkedEvent}
                onChange={(e) => setLinkedEvent(e.target.value)}
                aria-label="Link event participation"
                className="px-3 py-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs text-[#111615] dark:text-[#F5F7F4]"
              >
                <option value="">Tag Event (Optional)</option>
                {events.map((evt) => (
                  <option key={evt.id} value={evt.title}>
                    {evt.title}
                  </option>
                ))}
              </select>
            </div>

            {/* Media Attachments Row */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] hover:border-[#4A6B00] dark:hover:border-[#C6FF32]">
                <ImageIcon className="w-3.5 h-3.5 text-[#4A6B00] dark:text-[#C6FF32]" />
                Upload Photo
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>

              <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] hover:border-[#4A6B00] dark:hover:border-[#C6FF32]">
                <Video className="w-3.5 h-3.5 text-[#4A6B00] dark:text-[#C6FF32]" />
                Training Video
                <input
                  type="file"
                  accept="video/*"
                  onChange={handleVideoFileUpload}
                  className="hidden"
                />
              </label>

              {(mediaType !== 'none' || mediaPreview) && (
                <button
                  type="button"
                  onClick={() => {
                    setMediaType('none');
                    setMediaPreview('');
                    setVideoUrlDraft('');
                  }}
                  className="inline-flex items-center gap-1 text-xs text-red-500 font-semibold"
                >
                  <X className="w-3.5 h-3.5" />
                  Clear Media
                </button>
              )}
            </div>

            {mediaType === 'video' && (
              <input
                type="url"
                value={videoUrlDraft}
                onChange={(e) => setVideoUrlDraft(e.target.value)}
                placeholder="Or paste HTTPS training video clip URL..."
                className="w-full px-3 py-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs text-[#111615] dark:text-[#F5F7F4]"
              />
            )}

            {mediaError && <p className="text-xs text-red-500 font-medium">{mediaError}</p>}

            {mediaType === 'image' && mediaPreview && (
              <div className="rounded-xl overflow-hidden max-h-44 border border-[#DCE3DC] dark:border-[#293332]">
                <img src={mediaPreview} alt="Upload preview" className="w-full h-full object-cover" />
              </div>
            )}

            {mediaType === 'video' && mediaPreview && (
              <video
                src={mediaPreview}
                controls
                className="w-full rounded-xl max-h-48 border border-[#DCE3DC] dark:border-[#293332] bg-black"
              />
            )}

            <button
              type="submit"
              disabled={Boolean(session && !canPublish)}
              className="w-full py-2.5 rounded-lg bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold tracking-wide transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <TrendingUp className="w-4 h-4" />
              {session ? 'Publish to Khelvexa Feed' : 'Sign In to Publish'}
            </button>
          </form>

          {/* Feed Filters */}
          <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-5 space-y-4">
            <div>
              <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4] mb-2">
                Filter by Post Category
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['All', ...POST_TYPES] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTypeFilter(t)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      typeFilter === t
                        ? 'bg-[#C6FF32] text-[#080C0D]'
                        : 'bg-[#F6F8F5] dark:bg-[#101719] text-[#4D5954] dark:text-[#9BA5A1]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-bold text-[#111615] dark:text-[#F5F7F4] mb-2">
                Filter by Sport
              </div>
              <select
                value={sportFilter}
                onChange={(e) => setSportFilter(e.target.value as 'All' | SupportedSport)}
                aria-label="Filter community posts by sport"
                className="w-full px-3 py-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs font-medium text-[#111615] dark:text-[#F5F7F4]"
              >
                <option value="All">All 20 Athletics Disciplines</option>
                {SUPPORTED_SPORTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Right Column: Feed Stream */}
        <div className="lg:col-span-7 space-y-5">
          {visiblePosts.length === 0 ? (
            <div className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-10 text-center">
              <p className="text-base font-bold text-[#111615] dark:text-[#F5F7F4]">
                No posts match this sport or update filter yet.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSportFilter('All');
                  setTypeFilter('All');
                }}
                className="mt-4 px-4 py-2 rounded-lg bg-[#C6FF32] text-[#080C0D] text-xs font-bold"
              >
                Reset Feed Filters
              </button>
            </div>
          ) : (
            visiblePosts.map((post) => {
              const commentsOpen = openCommentsId === post.id;
              const isOwnPost = Boolean(
                session && (post.authorId === session.uid || post.authorId === activeAthlete.id)
              );
              const isEditing = editingPostId === post.id;

              return (
                <motion.article
                  key={post.id}
                  layout
                  className="rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] overflow-hidden"
                >
                  <div className="p-5 sm:p-6">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar
                          src={post.authorAvatar}
                          name={post.authorName}
                          className="w-11 h-11 rounded-xl shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-bold text-[#111615] dark:text-[#F5F7F4] truncate">
                              {post.authorName}
                            </span>
                            {post.authorVerified && (
                              <ShieldCheck className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32] shrink-0" />
                            )}
                          </div>
                          <div className="text-xs text-[#4D5954] dark:text-[#9BA5A1] truncate">
                            {post.authorSport} · {post.authorCity} · {post.postType} · {post.createdAt}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {isOwnPost && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleStartEdit(post)}
                              aria-label="Edit post"
                              className="p-1.5 rounded-lg text-[#4D5954] dark:text-[#9BA5A1] hover:text-[#111615] dark:hover:text-[#F5F7F4]"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeletePost(post.id)}
                              aria-label="Delete post"
                              className="p-1.5 rounded-lg text-[#4D5954] dark:text-[#9BA5A1] hover:text-red-500"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onReportTarget({
                              targetType: 'post',
                              targetId: post.id,
                              targetLabel: `${post.authorName}: ${post.content.slice(0, 60)}`,
                              authorUid: post.authorId,
                            })
                          }
                          aria-label="Report post"
                          title="Report inappropriate content"
                          className="p-1.5 rounded-lg text-[#4D5954] dark:text-[#9BA5A1] hover:text-red-500"
                        >
                          <Flag className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="mt-4 space-y-3 p-3.5 rounded-xl border border-[#4A6B00] dark:border-[#C6FF32] bg-[#F6F8F5] dark:bg-[#101719]">
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={editType}
                            onChange={(e) => setEditType(e.target.value as CommunityPost['postType'])}
                            className="px-2.5 py-1.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-xs"
                          >
                            {POST_TYPES.map((pt) => (
                              <option key={pt} value={pt}>
                                {pt}
                              </option>
                            ))}
                          </select>
                          <select
                            value={editSport}
                            onChange={(e) => setEditSport(e.target.value as SupportedSport)}
                            className="px-2.5 py-1.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-xs"
                          >
                            {SUPPORTED_SPORTS.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </div>
                        <textarea
                          rows={3}
                          value={editContent}
                          onChange={(e) => setEditContent(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-sm"
                        />
                        <input
                          type="text"
                          value={editMetric}
                          onChange={(e) => setEditMetric(e.target.value)}
                          placeholder="Metric highlight"
                          className="w-full px-3 py-1.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] text-xs font-mono-tabular"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingPostId(null)}
                            className="px-3 py-1.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332] text-xs font-semibold"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(post.id)}
                            className="px-3 py-1.5 rounded-lg bg-[#C6FF32] text-[#080C0D] text-xs font-bold"
                          >
                            Save Changes
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <p className="mt-4 text-sm sm:text-base text-[#111615] dark:text-[#D4DCD8] leading-relaxed">
                          {post.content}
                        </p>

                        <div className="mt-3 flex flex-wrap gap-2">
                          {post.metricHighlight && (
                            <div className="px-3 py-1.5 rounded-lg bg-[#F6F8F5] dark:bg-[#101719] border border-[#DCE3DC] dark:border-[#293332] font-mono-tabular text-xs font-semibold text-[#4A6B00] dark:text-[#C6FF32]">
                              {post.metricHighlight}
                            </div>
                          )}
                          {post.linkedAchievementTitle && (
                            <div className="px-3 py-1.5 rounded-lg bg-[#F6F8F5] dark:bg-[#101719] border border-[#DCE3DC] dark:border-[#293332] text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] inline-flex items-center gap-1.5">
                              <Award className="w-3.5 h-3.5 text-[#4A6B00] dark:text-[#C6FF32]" />
                              {post.linkedAchievementTitle}
                            </div>
                          )}
                          {post.linkedEventTitle && (
                            <div className="px-3 py-1.5 rounded-lg bg-[#F6F8F5] dark:bg-[#101719] border border-[#DCE3DC] dark:border-[#293332] text-xs font-semibold text-[#111615] dark:text-[#F5F7F4] inline-flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5 text-[#4A6B00] dark:text-[#C6FF32]" />
                              {post.linkedEventTitle}
                            </div>
                          )}
                        </div>
                      </>
                    )}

                    {post.imageUrl && (
                      <div className="mt-4 rounded-xl overflow-hidden max-h-80 border border-[#DCE3DC] dark:border-[#293332]">
                        <ResilientImage
                          src={post.imageUrl}
                          alt={`${post.authorName} update`}
                          sport={post.authorSport}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}

                    {post.videoUrl && (
                      <div className="mt-4 rounded-xl overflow-hidden border border-[#DCE3DC] dark:border-[#293332] bg-black">
                        <video src={post.videoUrl} controls className="w-full max-h-80" />
                      </div>
                    )}

                    <div className="mt-5 pt-4 border-t border-[#DCE3DC] dark:border-[#293332] flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => onToggleLike(post.id)}
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold transition-colors ${
                            post.likedByMe
                              ? 'text-[#4A6B00] dark:text-[#C6FF32]'
                              : 'text-[#4D5954] dark:text-[#9BA5A1] hover:text-[#111615] dark:hover:text-[#F5F7F4]'
                          }`}
                        >
                          <Heart className={`w-4 h-4 ${post.likedByMe ? 'fill-current' : ''}`} />
                          <span className="tabular-nums">{post.likes}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setOpenCommentsId(commentsOpen ? null : post.id)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4D5954] dark:text-[#9BA5A1] hover:text-[#111615] dark:hover:text-[#F5F7F4]"
                        >
                          <MessageSquare className="w-4 h-4" />
                          <span className="tabular-nums">{post.comments.length} Comments</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSharePost(post.id)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4D5954] dark:text-[#9BA5A1] hover:text-[#111615] dark:hover:text-[#F5F7F4]"
                        >
                          <Share2 className="w-4 h-4" />
                          <span className="tabular-nums">{post.sharesCount} Shares</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onToggleBookmark(post.id)}
                        aria-label="Bookmark post"
                        className={`inline-flex items-center gap-1 text-xs font-semibold transition-colors ${
                          post.bookmarked
                            ? 'text-[#4A6B00] dark:text-[#C6FF32]'
                            : 'text-[#4D5954] dark:text-[#9BA5A1] hover:text-[#111615] dark:hover:text-[#F5F7F4]'
                        }`}
                      >
                        <Bookmark className={`w-4 h-4 ${post.bookmarked ? 'fill-current' : ''}`} />
                        <span>{post.bookmarked ? 'Saved' : 'Save'}</span>
                      </button>
                    </div>

                    {commentsOpen && (
                      <div className="mt-4 pt-4 border-t border-[#DCE3DC] dark:border-[#293332] space-y-3">
                        {post.comments.map((cm) => (
                          <div
                            key={cm.id}
                            className="p-3 rounded-xl bg-[#F6F8F5] dark:bg-[#101719] text-xs"
                          >
                            <div className="font-semibold text-[#111615] dark:text-[#F5F7F4]">
                              {cm.authorName}{' '}
                              <span className="font-normal text-[#4D5954] dark:text-[#9BA5A1]">
                                · {cm.authorRole} · {cm.createdAt}
                              </span>
                            </div>
                            <p className="text-[#4D5954] dark:text-[#D4DCD8] mt-1">{cm.text}</p>
                          </div>
                        ))}

                        <form
                          onSubmit={(e) => handleCommentSubmit(post.id, e)}
                          className="flex gap-2"
                        >
                          <input
                            type="text"
                            value={commentDrafts[post.id] ?? ''}
                            onChange={(e) =>
                              setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                            }
                            placeholder={
                              session
                                ? 'Write encouragement or technical feedback...'
                                : 'Sign in to add a comment...'
                            }
                            className="flex-1 px-3 py-2 rounded-lg border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs text-[#111615] dark:text-[#F5F7F4]"
                          />
                          <button
                            type="submit"
                            className="px-3.5 py-2 rounded-lg bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Reply
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                </motion.article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
