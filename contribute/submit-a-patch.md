---
layout: article
title: "Submit a patch"
permalink: /contribute/submit-a-patch
redirect_from:
  - '/Contribution/Submitting-patches'
  - '/Contribution/CI-keywords'
  - '/Development/git-and-cr\lf'
---

## Set up Git line endings

Please configure your git repository with following commands:

* `git config core.autocrlf true`

* `git config core.safecrlf true`

## Patch review

Before the patches will be applied to the code base they will be reviewed by specific driver maintainer and additional contributor.

## Requirement to submit WHQL (HCK or HLK) logs for infrastructural changes

If the change is related to driver's infrastructure please submit WHQL logs for the driver with the changes.
To simplify WHQL test kit deployment in virtual environment it is recommend to use [VirtHCK](https://github.com/daynix/VirtHCK).

## CI keywords

Add into PR title

* _**CI-NO-BUILD**_ - to skip build process
* _**SKIP-HCK-CI**_ - to skip ALL HCK-CI WHQL tests
