// Node's native runner avoids Prisma/native-driver cross-realm errors in Jest VM.
import './persistence.db-spec';
import './auth.db-spec';
import './content.db-spec';
import './admin.db-spec';
import './learning.db-spec';
import './learning-schema.db-spec';
import './media.db-spec';
import './learner.db-spec';
import './classroom.db-spec';
import './assignment.db-spec';
import './attendance.db-spec';
import './reports.db-spec';
import './content-import.db-spec';
import './enrichment.db-spec';
import './enrichment-live.db-spec';
import './enrichment-target.db-spec';
