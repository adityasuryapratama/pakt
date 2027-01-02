# Database Schema — Cloud Firestore

```mermaid
erDiagram
    USERS ||--o{ NOTIFICATIONS : "has inbox"
    USERS ||--o{ FOLLOWERS : "followed by"
    USERS ||--o{ FOLLOWING : "follows"
    USERS ||--|| USERS_PUBLIC : "mirrors public fields"
    USERS ||--o{ POSTS : "authors"
    USERS }o--o{ GROUPS : "memberIds"

    USERS {
        string uid PK
        string email "private PII"
        map state "private synced app state"
        string displayName
        string handle
        timestamp updatedAt
    }

    USERS_PUBLIC {
        string uid PK
        string displayName
        string handle
        map avatar
        string bio
        string defaultPrivacy
        number followersCount
        number followingCount
        timestamp updatedAt
    }

    POSTS {
        string postId PK
        string authorUid FK
        string visibility "public | followers | private"
        string caption
        string imageData "compressed base64 <= 400KB"
        string link
        number likes
        list likedBy
        number reposts
        list repostedBy
        list viewedBy
        list comments
        timestamp createdAt
    }

    GROUPS {
        string groupId PK
        string ownerUid FK
        string name
        string due
        list memberIds
        list tasks
        timestamp updatedAt
    }
```

## Composite Indexes (`firestore.indexes.json`)

| Collection | Fields | Query Used |
| :--- | :--- | :--- |
| `posts` | `visibility ASC, createdAt DESC` | Public feed listener (`visibility == 'public'`) |
| `posts` | `authorUid ASC, createdAt DESC` | Own posts listener (`authorUid == uid`) |

## Known Future Improvements

- Move `groups/{groupId}.tasks[]` into a subcollection (`/groups/{groupId}/tasks/{taskId}`) to eliminate concurrent overwrite risks and enable per-task ownership rules.
- Move `posts.imageData` from inline base64 to Firebase Storage to reduce feed read payload sizes.
- Add pagination/prefix search for `users_public` beyond `limit(60)`.
- Move `followersCount`/`followingCount` updates and notification creation to Cloud Functions triggers.
