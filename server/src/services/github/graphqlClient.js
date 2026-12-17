import axios from 'axios';

const GRAPHQL_ENDPOINT = 'https://api.github.com/graphql';

const WRAPPED_QUERY = `
query GitHubWrapped($login: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $login) {
    login
    name
    avatarUrl(size: 256)
    bio
    company
    location
    url
    createdAt
    followers {
      totalCount
    }
    following {
      totalCount
    }
    contributionsCollection(from: $from, to: $to) {
      totalCommitContributions
      totalPullRequestContributions
      totalPullRequestReviewContributions
      totalIssueContributions
      totalRepositoryContributions
      restrictedContributionsCount
      hasAnyContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
            weekday
          }
        }
      }
      commitContributionsByRepository(maxRepositories: 100) {
        repository {
          nameWithOwner
          name
          url
          description
          isPrivate
          isFork
          stargazerCount
          forkCount
          pushedAt
          createdAt
          owner {
            login
          }
          primaryLanguage {
            name
            color
          }
        }
        contributions {
          totalCount
        }
      }
      pullRequestContributionsByRepository(maxRepositories: 50) {
        repository {
          nameWithOwner
          isPrivate
          owner {
            login
          }
        }
        contributions {
          totalCount
        }
      }
      pullRequestReviewContributionsByRepository(maxRepositories: 50) {
        repository {
          nameWithOwner
          isPrivate
          owner {
            login
          }
        }
        contributions {
          totalCount
        }
      }
      issueContributionsByRepository(maxRepositories: 50) {
        repository {
          nameWithOwner
          isPrivate
          owner {
            login
          }
        }
        contributions {
          totalCount
        }
      }
    }
    repositories(first: 100, ownerAffiliations: OWNER, orderBy: { field: PUSHED_AT, direction: DESC }) {
      totalCount
      nodes {
        nameWithOwner
        name
        url
        description
        isPrivate
        isFork
        stargazerCount
        forkCount
        pushedAt
        createdAt
        primaryLanguage {
          name
          color
        }
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
  }
}
`;

export function createGitHubError(message, status, code, meta = {}) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  Object.assign(err, meta);
  return err;
}

export async function fetchWrappedGraphQL({ login, year, token, now = new Date() }) {
  const isCurrentYear = year === now.getUTCFullYear();
  const from = `${year}-01-01T00:00:00Z`;
  const to = isCurrentYear ? now.toISOString() : `${year}-12-31T23:59:59Z`;

  let response;
  try {
    response = await axios.post(
      GRAPHQL_ENDPOINT,
      {
        query: WRAPPED_QUERY,
        variables: { login, from, to },
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'User-Agent': 'gitwrap-senahoj/1.0',
        },
        timeout: 15000,
      }
    );
  } catch (err) {
    const status = err.response?.status;
    if (status === 401) {
      throw createGitHubError('Token GitHub tidak valid atau sudah kedaluwarsa.', 401, 'GITHUB_UNAUTHORIZED');
    }
    if (status === 403 || status === 429) {
      const resetAt = err.response?.headers?.['x-ratelimit-reset']
        ? new Date(Number(err.response.headers['x-ratelimit-reset']) * 1000).toISOString()
        : null;
      throw createGitHubError(
        'Batas permintaan GitHub API tercapai. Coba lagi beberapa saat lagi.',
        429,
        'GITHUB_RATE_LIMITED',
        { resetAt }
      );
    }
    throw createGitHubError('Gagal terhubung ke GitHub GraphQL API.', 502, 'GITHUB_UPSTREAM_ERROR');
  }

  const { data, errors } = response.data || {};
  if (Array.isArray(errors) && errors.length > 0) {
    const notFound = errors.some((e) => e.type === 'NOT_FOUND');
    if (notFound) {
      throw createGitHubError(`Akun GitHub @${login} tidak ditemukan.`, 404, 'GITHUB_USER_NOT_FOUND');
    }
    const rateLimited = errors.some((e) => e.type === 'RATE_LIMITED');
    if (rateLimited) {
      throw createGitHubError(
        'Batas permintaan GitHub GraphQL API tercapai.',
        429,
        'GITHUB_RATE_LIMITED'
      );
    }
    if (!data?.user) {
      throw createGitHubError('Respons GitHub GraphQL tidak lengkap.', 502, 'GITHUB_UPSTREAM_ERROR');
    }
  }

  if (!data?.user) {
    throw createGitHubError(`Akun GitHub @${login} tidak ditemukan.`, 404, 'GITHUB_USER_NOT_FOUND');
  }

  return data.user;
}
