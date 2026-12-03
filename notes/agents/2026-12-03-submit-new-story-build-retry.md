# Submit-new-story deployment recovery

GCP test run 47074384343 failed to create the Gen 1 function with code
13 while Cloud Build 59716d94-619b-41b8-9db7-08536e393731 successfully
built the image. An isolated install and import of the generated
package also succeeded. For this exact ephemeral deployment error,
retry once from a fresh Terraform plan to refresh partial apply state.
Other failures continue to fail the first apply.
