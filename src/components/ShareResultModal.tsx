import { Check, Copy, Download, Share2, Swords, X } from 'lucide-react';
import { useState } from 'react';
import {
  buildShareEmojiGrid,
  buildShareText,
  downloadResultPng,
  ShareCardPayload,
} from '../utils/shareCard.ts';

interface ShareResultModalProps {
  payload: ShareCardPayload;
  onClose: () => void;
  onCreateDuel?: () => void;
  creatingDuel?: boolean;
}

export function ShareResultModal({
  payload,
  onClose,
  onCreateDuel,
  creatingDuel,
}: ShareResultModalProps) {
  const [copiedText, setCopiedText] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const shareText = buildShareText(payload);
  const emojiGrid = buildShareEmojiGrid(payload.resultsGrid);
  const refSuffix = payload.referralHandle ? `ref=${encodeURIComponent(payload.referralHandle)}` : '';
  const duelUrl = payload.duelCode
    ? `${window.location.origin}/?duel=${payload.duelCode}${refSuffix ? `&${refSuffix}` : ''}`
    : refSuffix
      ? `${window.location.origin}/?${refSuffix}`
      : window.location.origin;

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(duelUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `WitCraft — ${payload.title}`,
          text: shareText,
          url: duelUrl,
        });
      } catch {
        // User cancelled native share
      }
    } else {
      handleCopyText();
    }
  };

  const tweetUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 sm:p-8 shadow-xl">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <p className="text-xs font-medium text-slate-500 mb-1">
              Shareable Scorecard · @{payload.handle}
            </p>
            <h2 id="share-modal-title" className="font-display text-2xl font-bold text-slate-900">
              {payload.title}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            aria-label="Close share dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Crisp preview card */}
        <div className="bg-[#F8F9FA] border border-slate-200 rounded-xl p-5 mb-6">
          <div className="flex items-center justify-between gap-3 mb-3">
            <span className="text-sm font-semibold text-slate-900">{payload.subtitle}</span>
            <span className="font-mono-tabular text-sm font-semibold text-[#2563EB]">
              {payload.score} pts
            </span>
          </div>
          <div className="text-2xl tracking-widest mb-3" aria-label={`Results: ${emojiGrid}`}>
            {emojiGrid}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 font-mono-tabular">
            <span>{payload.correctCount}/{payload.totalCount} solved</span>
            <span aria-hidden="true">·</span>
            <span>{payload.timeSeconds}s</span>
            <span aria-hidden="true">·</span>
            <span>{payload.streak}-day streak</span>
            {payload.duelCode && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-slate-900">Duel {payload.duelCode}</span>
              </>
            )}
          </div>
        </div>

        {/* Action Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <button
            onClick={handleCopyText}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
          >
            {copiedText ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copiedText ? 'Copied Result' : 'Copy Emoji Scorecard'}
          </button>

          <button
            onClick={() => downloadResultPng(payload)}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Download PNG Card
          </button>

          <a
            href={tweetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 bg-[#F8FAFC] text-slate-800 text-sm font-medium hover:bg-slate-100 transition-colors whitespace-nowrap"
          >
            <Share2 className="w-4 h-4" />
            Post on X
          </a>

          <button
            onClick={handleNativeShare}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 bg-[#F8FAFC] text-slate-800 text-sm font-medium hover:bg-slate-100 transition-colors whitespace-nowrap"
          >
            <Share2 className="w-4 h-4" />
            Share via Device
          </button>
        </div>

        {payload.duelCode ? (
          <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">Direct Friend Duel Link</p>
              <p className="font-mono-tabular text-xs text-slate-800 truncate">{duelUrl}</p>
            </div>
            <button
              onClick={handleCopyLink}
              className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              {copiedLink ? 'Link Copied' : 'Copy Link'}
            </button>
          </div>
        ) : (
          onCreateDuel && (
            <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-4">
              <p className="text-xs text-slate-600">
                Lock in your score and send this exact question set to a friend.
              </p>
              <button
                onClick={onCreateDuel}
                disabled={creatingDuel}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Swords className="w-3.5 h-3.5" />
                {creatingDuel ? 'Creating...' : 'Create Duel Link'}
              </button>
            </div>
          )
        )}
      </div>
    </div>
  );
}
