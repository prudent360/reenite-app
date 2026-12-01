<?php

namespace App\Workspace;

/**
 * Turns the link admins paste for a space's walkthrough video into something the website can play:
 * a privacy-friendly YouTube embed, a Vimeo player, or a video file played directly.
 *
 * Videos are linked rather than uploaded because uploads are capped at a few megabytes.
 */
class TourVideo
{
    /** The homepage shows this space's tour (a setting holding the space id). */
    public const HOME_SETTING = 'workspace.home_tour_space_id';

    /**
     * @return array{provider: 'youtube'|'vimeo'|'file', url: string}|null
     */
    public static function parse(?string $link): ?array
    {
        $link = trim((string) $link);
        if ($link === '' || ! str_starts_with($link, 'https://')) {
            return null;
        }

        $parts = parse_url($link);
        $host = strtolower(preg_replace('/^(www\.|m\.)/', '', $parts['host'] ?? '') ?? '');
        $path = $parts['path'] ?? '';
        parse_str($parts['query'] ?? '', $query);

        $youtubeId = match (true) {
            $host === 'youtu.be' => trim($path, '/'),
            in_array($host, ['youtube.com', 'youtube-nocookie.com'], true) && $path === '/watch' => (string) ($query['v'] ?? ''),
            in_array($host, ['youtube.com', 'youtube-nocookie.com'], true) && preg_match('#^/(embed|shorts|live)/([^/]+)#', $path, $match) === 1 => $match[2],
            default => null,
        };
        if ($youtubeId !== null) {
            return preg_match('/^[A-Za-z0-9_-]{6,20}$/', $youtubeId) === 1
                ? ['provider' => 'youtube', 'url' => "https://www.youtube-nocookie.com/embed/{$youtubeId}?rel=0&modestbranding=1&playsinline=1"]
                : null;
        }

        if (in_array($host, ['vimeo.com', 'player.vimeo.com'], true)) {
            if (preg_match('#^/(?:video/)?(\d+)(?:/([A-Za-z0-9]+))?#', $path, $match) !== 1) {
                return null;
            }
            $hash = $match[2] ?? ($query['h'] ?? null);

            return ['provider' => 'vimeo', 'url' => "https://player.vimeo.com/video/{$match[1]}".($hash ? '?h='.urlencode((string) $hash) : '')];
        }

        if (preg_match('/\.(mp4|webm)$/i', $path) === 1) {
            return ['provider' => 'file', 'url' => $link];
        }

        return null;
    }
}
