# Notification System Design

This document details the system design, API contracts, database schemas, caching strategies, and distributed architecture for the Campus Notifications Microservice across multiple growth stages.

---

## Stage 1: API Design & Real-Time Sync Contract

### Core System Actions
1. **Fetch Notifications**: Get a paginated list of notifications for the logged-in student.
2. **Mark Notification as Read**: Mark a specific notification as read.
3. **Mark All Notifications as Read**: Mark all notifications as read for the logged-in student.
4. **Broadcast Notification**: Allow administrators/placement officers to broadcast a new notification to a target set of students.
5. **Real-Time Notification Stream**: Establish a persistent connection to stream notifications to online students instantly.

### REST API Specifications

#### 1. Fetch Notifications (GET)
*   **Endpoint**: `/api/notifications`
*   **Headers**:
    *   `Authorization: Bearer <JWT_TOKEN>`
    *   `Accept: application/json`
*   **Query Parameters**:
    *   `page`: Integer (default: 1)
    *   `limit`: Integer (default: 20)
    *   `status`: String (values: `all`, `read`, `unread`, default: `all`)
*   **Response (200 OK)**:
    ```json
    {
      "success": true,
      "page": 1,
      "limit": 20,
      "totalNotifications": 142,
      "totalPages": 8,
      "notifications": [
        {
          "notificationID": "d146095a-0d86-4a34-9e69-3900a14576bc",
          "type": "Result",
          "message": "Mid-Semester grades are out for CS-401.",
          "timestamp": "2026-06-26T11:00:00Z",
          "isRead": false
        },
        {
          "notificationID": "b283218f-ea5a-4b7c-93a9-1f2f240d64b0",
          "type": "Placement",
          "message": "CSX Corporation hiring for SDE interns.",
          "timestamp": "2026-06-26T10:45:00Z",
          "isRead": true
        }
      ]
    }
    ```

#### 2. Mark Notification as Read (PATCH)
*   **Endpoint**: `/api/notifications/:id/read`
*   **Headers**:
    *   `Authorization: Bearer <JWT_TOKEN>`
*   **Response (200 OK)**:
    ```json
    {
      "success": true,
      "message": "Notification marked as read."
    }
    ```

#### 3. Mark All as Read (POST)
*   **Endpoint**: `/api/notifications/read-all`
*   **Headers**:
    *   `Authorization: Bearer <JWT_TOKEN>`
*   **Response (200 OK)**:
    ```json
    {
      "success": true,
      "message": "All notifications marked as read."
    }
    ```

#### 4. Broadcast Notification (POST - Admin Only)
*   **Endpoint**: `/api/notifications`
*   **Headers**:
    *   `Authorization: Bearer <ADMIN_JWT_TOKEN>`
    *   `Content-Type: application/json`
*   **Request Body**:
    ```json
    {
      "type": "Placement",
      "message": "Google India off-campus drive open now.",
      "targetStudentGroup": "all" 
    }
    ```
*   **Response (202 Accepted)**:
    ```json
    {
      "success": true,
      "message": "Broadcast job scheduled successfully.",
      "jobID": "job_99214a1a"
    }
    ```

### Real-Time Sync Mechanism: Server-Sent Events (SSE)

We choose **Server-Sent Events (SSE)** rather than WebSockets or Long Polling for real-time sync:
*   **Unidirectional Flow**: Notifications are strictly pushed from server to client. WebSockets are designed for bidirectional full-duplex communication (e.g. chat rooms), which introduces unnecessary complexity.
*   **Native Reconnection**: SSE runs over standard HTTP, and browsers automatically handle reconnections with exponential backoff.
*   **Firewall Friendly**: Since SSE uses standard HTTP/S (typically port 80/443), it bypasses firewall rules that often block custom WebSocket protocols.
*   **Low Overhead**: SSE has less packet overhead than WebSockets and works efficiently with HTTP/2 multiplexing.

#### Real-Time SSE Stream Endpoint
*   **Endpoint**: `/api/notifications/stream`
*   **Headers**:
    *   `Authorization: Bearer <JWT_TOKEN>`
    *   `Content-Type: text/event-stream`
    *   `Cache-Control: no-cache`
    *   `Connection: keep-alive`
*   **Event Payload Format**:
    ```text
    event: new_notification
    data: {"notificationID":"ea836726-c25e-4f21-a72f-544a6af8a37f","type":"Result","message":"Project review schedule updated","timestamp":"2026-06-26T11:05:00Z"}
    ```

---

## Stage 2: Persistent Storage & Schema Design

### Storage Database Choice: PostgreSQL
We recommend **PostgreSQL** as the persistent storage engine for the following reasons:
1.  **ACID Compliance**: Crucial for tracking notification status (read vs unread) accurately without discrepancies.
2.  **Relational Model Integrity**: The entity relationships between `students`, `notifications`, and their relational mapping are highly structured.
3.  **Indexing and Query Optimization**: PostgreSQL handles complex composite indexing, partitioning, and JSON fields (if schemas need extension) exceptionally well.

### DB Schema (SQL DDL)

```sql
-- Students Table
CREATE TABLE students (
    student_id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    roll_no VARCHAR(50) UNIQUE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Master Notifications Table (Stores the content of the notification once)
CREATE TABLE notifications (
    notification_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    notification_type VARCHAR(20) NOT NULL CHECK (notification_type IN ('Event', 'Result', 'Placement')),
    message TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Student Notifications Mapping Table (Tracks read state per student)
-- Uses composite primary key for quick lookups and integrity
CREATE TABLE student_notifications (
    student_id INT REFERENCES students(student_id) ON DELETE CASCADE,
    notification_id UUID REFERENCES notifications(notification_id) ON DELETE CASCADE,
    is_read BOOLEAN DEFAULT FALSE,
    read_at TIMESTAMP WITH TIME ZONE NULL,
    PRIMARY KEY (student_id, notification_id)
);

-- Indexes for performance (Crucial for query speeds at scale)
CREATE INDEX idx_notifications_created ON notifications(created_at DESC);
CREATE INDEX idx_student_notifications_unread ON student_notifications(student_id) WHERE is_read = FALSE;
```

### Potential Scale Issues (as volume grows to millions)
1.  **Join Overhead**: Running `JOIN` queries between `notifications` and `student_notifications` for millions of records will cause disk I/O bottlenecks.
2.  **Index Size**: As rows increase, indexes can become too large to fit into RAM, forcing slow disk reads.
3.  **Write Amplification**: When an admin sends a notification to all 50,000 students, it requires inserting 50,000 rows into `student_notifications` simultaneously, locking the table and overloading the database.

### Solutions to Scale Issues
1.  **Horizontal Table Partitioning**: Partition the `student_notifications` mapping table by ranges of `student_id` or hash key to spread disk reads.
2.  **Archiving Strategy**: Periodically move notifications older than 30 or 60 days to a cold storage history database to keep the active database small and responsive.
3.  **NoSQL Migration for Read/Write Mapping**: If read/write rates grow excessively, migrate the status mappings to a NoSQL database like MongoDB (using a sub-document array of read students) or Cassandra (optimized for high-throughput writes).

### Core Queries Based on SQL Schema

#### Fetching Unread Notifications for a Student:
```sql
SELECT n.notification_id, n.notification_type, n.message, n.created_at
FROM student_notifications sn
JOIN notifications n ON sn.notification_id = n.notification_id
WHERE sn.student_id = 1042 AND sn.is_read = FALSE
ORDER BY n.created_at DESC;
```

#### Marking a Specific Notification as Read:
```sql
UPDATE student_notifications
SET is_read = TRUE, read_at = NOW()
WHERE student_id = 1042 AND notification_id = 'd146095a-0d86-4a34-9e69-3900a14576bc';
```

---

## Stage 3: Query Optimization & Indexing

### Query Performance Analysis
The query in question is:
```sql
SELECT * FROM notifications WHERE studentID = 1042 AND isRead = false ORDER BY createdAt DESC;
```

*   **Is this query accurate?**
    Yes, it is functionally correct assuming the schema has all fields flattened in a single `notifications` table.
*   **Why is it slow?**
    Without an index, the database must perform a **Full Table Scan (Sequential Scan)**, scanning all 5,000,000 rows one by one to find records matching `studentID = 1042` and `isRead = false`, and then perform an in-memory or on-disk sort for the `ORDER BY createdAt DESC`. This uses massive CPU and disk IO.

### Solution: Composite Index
We should add a **Composite Index** covering all columns used in the `WHERE` and `ORDER BY` clauses:
```sql
CREATE INDEX idx_notifications_student_unread_date 
ON notifications(studentID, isRead, createdAt DESC);
```

#### Computation Cost & Performance Impact:
*   **Read Performance**: The lookup time drops from $O(N)$ (where $N = 5,000,000$) to $O(\log N)$ (typically 3-4 index node reads). The query returns in a few milliseconds instead of seconds.
*   **Write Performance**: Adds a minimal $O(\log N)$ overhead on new `INSERT` operations and `UPDATE` operations modifying `isRead`. This is a highly acceptable trade-off since reading notifications is done orders of magnitude more frequently than writing them.

### Evaluation of Team Member's Suggestion: "Index every column"
Adding an index on every single column is **ineffective and highly discouraged** because:
1.  **Index Bloat**: Each index consumes disk space. Indexing all columns might double or triple the database size.
2.  **Write Degradation**: Every `INSERT`, `UPDATE`, and `DELETE` operation will require updating *all* indexes, slowing down database writes significantly.
3.  **Single Index Rule**: Databases typically use only one index per table access path. If you have separate indexes on `studentID` and `isRead`, the database cannot merge them as efficiently as a single composite index, and indexing columns that are never searched (e.g. `message` text) is entirely useless.

### Query to Find Placement Notifications in the Last 7 Days:
```sql
SELECT * FROM notifications 
WHERE notificationType = 'Placement' 
  AND createdAt >= NOW() - INTERVAL '7 days'
ORDER BY createdAt DESC;
```

---

## Stage 4: High-Throughput Cache Layer

### Proposed Solution: Redis Caching Layer
To prevent the database from getting overwhelmed by students fetching notifications on every page load, we should cache the active/unread notifications in **Redis** (an in-memory, key-value data store).

### Caching Strategy
*   **Key Design**: `student:1042:unread_notifications`
*   **Data Structure**: Redis **Sorted Set (ZSET)** or a serialized JSON string.
    *   *ZSET Approach*: The member is the notification JSON, and the score is the timestamp (unix epoch). This allows pagination and sorting directly in cache.
*   **Cache-Aside (Lazy Loading)**:
    1.  When a student requests unread notifications, check Redis first.
    2.  If it is a cache hit, return the data immediately.
    3.  If it is a cache miss, fetch the data from the PostgreSQL database, write it to Redis with a TTL (e.g., 2 hours), and return it to the student.

### Tradeoffs of Caching Strategies

| Strategy | Pros | Cons |
| :--- | :--- | :--- |
| **Cache-Aside / Lazy Loading** | - Cache only populated with requested data.<br>- Node crashes do not cause data loss (source of truth is DB). | - Cache miss penalty on first load.<br>- Stale data risk if DB updates are not synchronized with cache. |
| **Write-Through / Direct Cache Invalidation** | - Immediate cache updates on notification read.<br>- High data consistency. | - Higher write latency since both DB and cache must be updated on writes. |
| **Time-to-Live (TTL) Expiration** | - Simple cache cleaning.<br>- Limits database sync delays. | - Users might see stale data until TTL expires if explicit invalidation fails. |

---

## Stage 5: Async Notification Broadcast

### Shortcomings of the Synchronous Implementation
1.  **Blocking Execution (Latency)**: Making synchronous API calls (`send_email`) inside a loop for 50,000 students will block the server thread for hours. If each email API call takes 200ms, the process takes **2.7+ hours**! The HTTP request will time out instantly.
2.  **Cascading Failures**: If the email service fails (e.g., rate-limits or network failure) at the 200th student, the execution halts. There is no mechanism to know where it failed, retry, or ensure that the remaining 49,800 students receive their notifications.
3.  **Resource Overload**: Running 50,000 DB operations sequentially inside a single execution thread will block database connections and freeze the entire system.

### Asynchronous Queue Redesign
We should decouple the request handling from processing using a **Message Broker / Job Queue** (e.g., RabbitMQ, Redis-backed BullMQ, or AWS SQS):

1.  **Publish Broadcast Event**: When HR clicks "Notify All", the controller inserts the notification into the master table and publishes a `broadcast_notification` job to the queue. The API returns HTTP `202 Accepted` immediately.
2.  **Worker Processing**: Independent worker nodes consume jobs from the queue.
3.  **Batching & Parallelism**: Workers fetch the list of 50,000 students, split it into chunks (e.g., 1,000 students per batch), and spawn sub-jobs (`send_email_batch`, `push_notification_batch`) to process them in parallel.
4.  **Idempotent Retries**: If `send_email` fails for a student, that specific job is pushed to a **Dead Letter Queue (DLQ)** and retried with exponential backoff.

### Should DB Save and Email Happen Together?
**No. They must be decoupled:**
*   **Database Save** is fast and acts as the persistent source of truth (system state).
*   **Email Sending** is slow, prone to network issues, and relies on external third-party APIs.
*   By saving to the DB first, we guarantee that the notification exists in-app. If email fails, it does not corrupt the application state, and the email retry worker can attempt sending again later without losing context.

### Revised Asynchronous Pseudocode

```python
# Publisher (API Controller Route)
function notify_all_controller(message: string, notification_type: string):
  # 1. Save master notification details
  notification_id = db.insert_notification(message, notification_type)
  
  # 2. Enqueue the broadcast job to the Message Queue
  queue.publish("notification_broadcast_job", {
    "notification_id": notification_id,
    "message": message
  })
  
  # 3. Return accepted status immediately
  return http_response(status_code=202, body={"message": "Broadcast is processing."})


# Worker: Broadcast Handler
function process_broadcast_job(job_data):
  notification_id = job_data.notification_id
  message = job_data.message
  
  # Fetch all target student IDs in chunks to prevent memory overhead
  student_ids_cursor = db.get_all_student_ids_cursor(chunk_size=1000)
  
  for chunk_student_ids in student_ids_cursor:
    # 1. Bulk insert mapping records in DB (highly optimized single query)
    db.bulk_insert_student_notifications(chunk_student_ids, notification_id)
    
    # 2. Queue separate parallel jobs for external communication
    for student_id in chunk_student_ids:
      queue.publish("send_email_job", {
        "student_id": student_id,
        "message": message,
        "retry_count": 0
      })
      
      queue.publish("push_app_job", {
        "student_id": student_id,
        "message": message
      })


# Worker: Email Sender Job
function process_send_email_job(job):
  try:
    student_email = db.get_student_email(job.student_id)
    email_api.send(student_email, job.message)
  except EmailDeliveryException as e:
    if job.retry_count < 3:
      # Retry with delay
      queue.publish_delayed("send_email_job", {
        "student_id": job.student_id,
        "message": job.message,
        "retry_count": job.retry_count + 1
      }, delay_seconds=60 * (2 ** job.retry_count))
    else:
      # Exceeded retries, push to DLQ for manual admin review
      queue.publish("failed_emails_dlq", job)
```

---

## Stage 6: Priority Inbox Implementation

### Priority Inbox Logic
We rank notifications by calculating a composite **Priority Score** combining both static **Weight** and dynamic **Recency (Age)**:

$$\text{PriorityScore} = (\text{Weight} \times \text{BoostSeconds}) + \text{TimestampUnixSeconds}$$

where:
- **Weights**: `Placement = 3`, `Result = 2`, `Event = 1`.
- **BoostSeconds**: $24 \text{ hours} = 86,400\text{ seconds}$. This creates a rolling priority window where a fresh exam Result can temporarily bubble up over a days-old Placement notification, which is extremely user-friendly and realistic.
- **TimestampUnixSeconds**: The Unix epoch value in seconds representing the creation date.

### Efficient Real-Time Top-10 Maintenance
As new notifications arrive continuously, sorting the entire database of 5,000,000 notifications is extremely slow. We can maintain the top 10 efficiently using the following methods:

1. **Redis Sorted Sets (ZSET)**:
   - We store the student's unread notifications in a Redis Sorted Set where the member is the Notification ID and the score is the computed `PriorityScore`.
   - When a new notification arrives:
     ```redis
     ZADD student:1042:unread_notifications <PriorityScore> <NotificationID>
     ```
     This inserts the record in $O(\log M)$ time where $M$ is the number of unread notifications for that student (typically < 100).
   - To fetch the top 10:
     ```redis
     ZREVRANGE student:1042:unread_notifications 0 9 WITHSCORES
     ```
     This retrieval takes a blazing fast $O(\log M + 10)$ time.
   - To prevent memory growth, we can trim the set to a maximum size of (say) 50 since old notifications fall off the top ranks.

2. **Min-Heap (Priority Queue) in Memory**:
   - If processed on the application server, we can maintain a bounded **Min-Heap** of size $K = 10$.
   - For each incoming notification, we compare its `PriorityScore` with the root (minimum) of the heap:
     - If the new notification's score is larger, we remove the root and insert the new notification ($O(\log K)$ time).
     - If it is smaller, we discard it ($O(1)$ time).
   - This maintains the top 10 in $O(N \log K)$ overall time, which is highly efficient.
