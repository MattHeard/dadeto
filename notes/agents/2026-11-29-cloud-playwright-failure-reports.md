# Cloud Playwright failure reports

The Paint failure in cloud workflow run 46249930404 also lost the HTML report and attachments. The Cloud Run entrypoint called the uploader only after Playwright resolved successfully.

The cloud runner now attempts report upload when Playwright fails. If uploading also fails, the runner reports the upload error and retains the Playwright error as the command failure. Reproduce the failure branch without a browser by putting an npx stub that exits nonzero first in PATH and setting REPORT_BUCKET. With no reports, the output should contain both failure messages.
