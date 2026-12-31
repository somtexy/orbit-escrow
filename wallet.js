// OrbitEscrow v26 — Albedo-only wallet integration (Chinonso spec, 29 Dec).
// WalletConnect relay/domain failure and xBull not working on his phone;
// Albedo is the proven route (connected GAI3...FIWE on phone, 19:15).
// Picker shows ONLY Albedo with its real official logo (embedded locally).
// One Connect button -> kit picker (Albedo) -> approve in Albedo web signer.
// Testnet fixed. Session persistence is the kit's own.
let kitPromise = null;
function loadKit() {
  if (!kitPromise) {
    kitPromise = (async () => {
      const { StellarWalletsKit, Networks, AlbedoModule } =
        await import("./wallet-kit.bundle.js?v=36");
      const orbitTheme = {
        background: "#0c1326",
        "background-secondary": "#101a34",
        "foreground-strong": "#ffffff",
        foreground: "#f2f5fd",
        "foreground-secondary": "#9fb0d4",
        primary: "#7c5cff",
        "primary-foreground": "#ffffff",
        transparent: "rgba(0, 0, 0, 0)",
        lighter: "#16224a",
        light: "#121c3a",
        "light-gray": "#7286ad",
        gray: "#4a5a82",
        danger: "#ff5c7a",
        border: "rgba(124, 140, 200, 0.22)",
        shadow: "0 24px 60px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(124, 92, 255, 0.25)",
        "border-radius": "1.25rem",
        "font-family": '"Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
      };
      const albedo = new AlbedoModule(); // web signer, no install
      albedo.productIcon = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAJAAAACQCAYAAADnRuK4AAAkgklEQVR42u2de5SdZX3vP7/ned99m5ncJBICCCINyKCnECygqBkgAcJFKc6ocCxia6YiEKj11HXOOu7ZnnVabUVMQO3EU7RaaZ2pWkXCJZGJFVQKWS5qoxURq6UJJMjkMrNv7/s8v/PHu/fODEGyJ0wmc9m/tfaamT378rzP+31+9wu06LeR1B4tatEESFUYUAuagGdgwJIfClBtgalFL5PyalqbMJ6C1hY0WI+AKH/+9VfQll2NzZyCqwqYZ1D5d5bmHqJHSqgKItrar4RaJ6rBXbaFqAptbdfSsehLtLX/L9oX/E/mLVyP5Zts3/d5bt+0DKmJtRa1ALRfXRZgl0dEETkXJGbvcJHRvVX2DVdA08xfdA3ef4TuQbP/PS1qAQjAe0OhK+aT3z0e5QSqlQCRNJAC0njviF2MmN/hvPY2enocH/1oa+9aOlCNNmy1gCcon48Nf5eo4kHNfiveGLyzKFXIzqO/v0Rvb9TauBYHSsz23uUxtw5kgdVkciHe+3EySrBUSx7hzRA/ROU15yR601DQAtBcp0EMiCLzz8XaiymNKCIH7otXJcyEoCWM3ZE8ucK3ADTH1We68eSHAgyX0DZvHqrRi++LGqKyR8ypROUrWbcx3RJgcx1A+Xzi01nklmHDbor7/G/VC0Uk8UZ7T7btLxH7puQz5rZzcW4DqK9Paz6dLnJtJ+Cce8k9EQHEI2YUtc9QEE/noLQANFeVZxFlePFC1H0g0X2wB3kPiASURjwiN/Lp+0+np8e1ADQntZ9aOCKK30SurRPnPIg5yHsEVTC2g3kL/hgjfeSHMi0AzVW6cWOaWK8njhWZSOqGePY+H+F1Bdk43VDIWwCaY3RK9rWEqQuIIz0o93mhRQaWML2IlLym/mQLQHONfPxBBHtIuT6JDiUE2jO3/SBzU4MWPvvAYiL7S4zk0EP0BxoDzu/k+dKrKVxRbHGguWJ9IUpsPoiVHKov57PAmFeyKPuuBjDnGNk5eWiuvjWLq/w1xi48ZO7T2EEL3h3D2SfdyYotwne/q3NrM+cSDQxY+vqU0u53gx6Pn4RQVsLBzmDhuReMcUy2ADQraZDE/yP6B4SpEO8mChZFXyDzvIMgDDH2w4go27rnFAeaOzJ7YMDS0+O5fdM5eL2HMLWQuKpNpxZq7aWShMMab1NVgpQQVUfBX8naizYDBhHX4kCziYZPMoDi+UNSmflEEwAPqgQhoCN49xuCUIFE/okIrurJZNoQewMiyuDgnEl5nRsAyqthzfKY2+49EXgjYswEKis8NiXEbg+qVyHmEwSBoF5omHA1roSex/pNFyYprw8GLQDNFlq61Sa6T/g2jJxCtdS8ya0qGAO4e1h70QMId1IuPUy2XQDX2Me4GpNrX4RyHQCdu3QumPWzH0CqwprlcZJ+6i4m225A46ZkjKoSpoRq5RmUvwAVblz5G0S/TLnoMDbYz4UwVCtg5HzW3ddFT48jv8W2ADTTqXdDgIiy2K/C2t+jPNp83EtEUK8I93LzRf9GfjCpHVuS+grIo4RpaMTAxBDHEbl5S1Dz9rlizs9+AB2zPfHNeL+S3LxFOBc3fd3GOuJ4lHTwl6gKfT0RG7YG9HSNoPoFKqUYCcwYm9ZSHlGsuYxn5p1OoStO6uxbAJqZ1D1gKRRidi1YhvcXUynyognzv83ySmUsmDvp7fp3+voEQek9Kyavhqr/CvCvBJYxviFDHMdkO07C2FXk1TA42OJAM5ZOW5zoObGcSbbtVKKqo5nwjapiU0Jx5B95vvq/yecNhULdba3QZ/jwRaN4+RJxNcaYsfqUpVJUYncdCzcfx2CPm81507PXSqinaGzYEFA56c9pn/8hRnZHIKmDgscYQdmOscu5oeuZF3cN5A0LVszDxj/GBsfh4jGf4WNyHQHl8nu58fy/bTRuaHGgmXY8RNl9dAZ4DdWqNHW9gmIsqH8cVxp+yVyhW7p24/mHJCAr476YOFI0eg/9m+aD6GztL2RmNXgG1JLJXgScQVylSevLE4bg+SHPPxL9VodjoeBRFdJtn8b7yjivgIilWvGk21ZQdp2zmdfPZg4kPLv5nWTavwR6XC1wapp9K8ZvboDkpUD6gTf+F+g3MIbxgVYBVYvY9ySWWEuEzRzK55O4F/oEYSqLNpuvrB4TBJRGH0crv2geqsEXMYZx3EowVMsK/AHPbjp6tuqcsxNAhYLnEw91IMH1lItKs4lziiOTA5FvMnzFrro6c1AjxOd+QLWyo7afOuZ/SpjO4eWyxt8tAM0EDjQUkCm9n3T2OuKKNu37EYQ4qiIMURBfM7/1JSEH8PpSERgkndkfpa9bgj4G0auYpVUbsxBAKhS6YnC7iaoObVJsKI4gbakUt4I+MaGv7OqKEf0mqjIuxzoJhYDyZm4bWtAC0Izw/YiyfvMlSHAB6uwEUn48mawgZiPPPfwMeTV8THxz3wmMRj+iUvoXgsAwNtHaAyJZrL6pppu1ADRtwSOi5L+xANV+OhZcTRw3q7h6rA0ojjyHMf+ceJ23mKaEjtR8POVL94D5GzJtguLGSTljFY3/6KBWXQtAR5D6akBZkPld0MWM7ombzwpUTyolxNE21D2ZPLfFT+i7C+IJ9HuUR3+JDe04XUhEQC/g9nteN45rtQA0nWhLci0mfAsiKVSbzwhUlFQOjPkpz618BtWxsa8mrD7x5POGneHPid1XybUbYH9sw8UQpNrR9J8hovTNnjyh2QOgzl2JwBF/GamMwftmrR5HKh0yMvwUPrqTgngGD6HnT2dnory7eCPFPbswNmxwIVVNuJBfxe33nEWhK6Z7duQLzQ4AJRUXjnUPvhXl5KbLdVQVYy3VShmn/5ubVz9K/2PhIfX86e72oMItP3wYz0YyOUHVNURYVFXCzGJc6iYALjzJtAA0XWhxLW1D4qtJpRYSV2t6x0H9PkqYAtHvcvPKu+gesKxZHh/SGkSU/q0BUvDAP1HcV8KYsBHeSJRtgAu47cGz6T0rmg1dXs2s4D5dKxx/df+rcXoBYhmnwL6U5mOsoTxaxgdfSrjCsHlZczDWLI/J5w2lzHeAIdI5oOEKEOKKJ5tdinXvBmDHE9IC0JGm4eGkTW86uIZ05gSiskeb8Dyrgg3BmCeppO8mnzf09sYvay0iCp0Bf3bePvDfIiqXMFL3Zgta40I+XsUd953MhjXxTM+dntkAyucN29c4/u/Gxfh4FWEqQNU35fkxRnBRjOdbyQ1fcbCwRZMmfXfEwIBF3deJo5+SyuyPgQmWStmRaT8Fb6+cDRH6mQ2gpZdbCuLpsBeRSi+nPOpobnyDYg04V6JEfxL+OD+elDWJKMPDhrWrd4G5m6gaJRHZui6Ex1iDusv41L3H0NPjZ3LK68wFkKqw/W7HHQPtqFxKKpOrjSho6jYnPEH/mY+s/HXt98lbW+8aR/eAJQruwLsdpFIy5uMDyiMxmY5zCFIrAJ3JrYJnLoD6tlgKBY9bsBy4nNI+pdnhMSLgFfCfr4VAJnlx4unuhj/teg70buIIpJF4LyiaODvdVdw2tCDhQjMzTjZDAaRCocvVot9vp21+G17jpkz3BoD8Dp7/4b01q2vydZFukrhXNVpP7Eawdiz/CyiNOmzwdmy1M+FCndIC0JQpz7XkrDs2n46x76I8oog0mTSmig0BvkChUD1saxRR+vqEP730CQxbxmNUBPCkMxbVq+hWW3NeSgtAU0H1ZC/HpbTNW4L3UdPXIqK4OELDLx7+dfYlqAlkHc6Nz24ULKWiYsJ3c+7mExquhRaApkB5Bnjl/ccS2PdT3Nu87gOOMC34+GsM7/zV4V9szUy/fuVm4N9e4KQ0qHdk25YQyEryeTMTh/nOPABJzf/jZBWZ3Emod01fR9JlTBBzJ4We6tSC3t9BkEpE1zguNKKovwFW5Fo60NQgSMmd0YbyYcqjnqY7zaonCA2l4qNU463juNlhX7IoVd1IVB0Zr+eI4B2kM6ezUM+eiXlCM1EHErLt55HKnoKLpfkehzgyOcEEf83eH+ye8vnvod+Jjx/EBoKOSXkVIzjnMe6mlgibIoGA97145ycw3sJjg4Di6C+I/EMUCr6RwThVdNMlVcRuJJVJvNHjVucMohex7qHXjBHULQAdFvrc5mMRuQjvzAQ2OibXLvj4LvYFT5FXQ0Gmbt5pndsp36NSjFDMuCpWVZAgDSO9M80amzkAqusHTq/D2kzzm6wea0NG9+0ANlLoiqc8dND4turTOLeZbM6MSfPY7xoSezVf+GWmJsqkBaDJpL4+Ia8Gr9dNKPSguKRSwt/D2lU/BEySPTjFir+qsHb1XkzwNyAlRGWcczGpH1vCvl9cC8DAgGkBaLIo6TTmWbTpGjDHTYDFe2wQMrJ7H/ivA9Dfb4+IsloH/Y3nf43SvvejFGtZilrTg5RUyoL+QZIj1N0SYZNGpy2W2pjtDxCGqXHNnF5a7CnpDIg8yMmvfpB83rBmTXyErkIbAdOM/TbI90jnBKnVkClJr2n1nTzT0UU3fib0V5z+AMoPBRS6YtReiTGvx7n6dh/sxCd5N+VSEcw/snpZBTqDI2oqf+xjSQhmzYV7EZ7CBjQ6h4gILlJSmfmofU/SWXaLtAD08g6twBa49ftZxLyPVLoNF2lTUXfvIZUWvH8MrX6LAbUUuqMjbAiMaXputlIpVzBixxwIRQyoP491G1/Dli3TPtlsegOof2tAoRBjixeDnksUgWmCg6gq1hqq5SKGO1m7ei+bN5hpkUK6fXkisnxlE9XyT0hlDY2O92Kolj2Z3KsgfA+FgmfpVtsC0KGa7dvvdvT3hxh/Nbn2dlzsmkqYB8EG4N022oOvkh8K2NAbT4vrKohnTX/I2tVPg/0OqqB+PxdSFBsEQBfrNi5uVHq0ADRB2rAhoFDwlE/uQnUl1bI2nTBmA4iqVTDruK6rzE92HZ6ksUOlY5bVq2i/RqW4nXBs4r0aSqOKMeeg4UpElKWX2xaAJsx9ttfYenwV7QvmE8fNd5hPUlb/k5suvIvubstgz/Sa3VXoiul/LOSmlY8g5pFx2YqIoMRk21PAxQwMWHqXx9M10Do9ATQ4mDQ3WHffGzHmbZRGFZnAfFfvwXJX0ql1wE/La9y+TxFRvHyZcmkEa83+yg21lEcVyyp2zDsbRBkcNC0ANUvbtiXzLURW077gaLyLJjAgJXHKIfc2/p6OVFiRVG7cfOE3EH0i6U3duAiDdxHtC45G7Pl0D1im6cSE6Qegutd5R/uJYN7B6L6JZByCEiEiVN3PGs9MSxKlu+Zt9vI3VCuKteNHJhRHFOGdvPUVyciEaVjFOv0AdNq25Iab8Gyy7afgJqD7qELHghDkR3zo4ueZ7tQjSQ9HDe5C5GnE6DgAxZEj03Y63p/T4MwtAB1EeS4UPAND7cT+Gly1ecsLPEGgjAx/Dq+9Mya7ry8v3NK1G7grGaP5AnEcR4r37+UTD3VMxxZ50wtAdazs0FPI5M6nUvXNiy/1pDIe9V/h5pWPNuVwnBa6UA0UGtyBd6UX6GwB1aonkz2fTLE2MmF6Xdd0E2FKPh+g8VVYk0EmkFmlgAks3ixJmhvMoPxiEWVt19MIX0saco65blEQkwLePR37CU0nACU3PPOGDoT3Jx3mmywW9OrIZAP27f4L5gf3JEV6Myy/WFXA3HagyBZLuaiI/CFtHNUC0EvzEGjLXEoqcxT1njrN6D5GDNXqHoz9Ktd1lWdktwsRxb9qG3H0AGFKxvWaBgjTbWTdO1sAOhgXUn99Ld+n2Q7hiQMuk81AvJSZTGuXVRD9DGEqORj7wSW4GNRfj06vwzF9FqMq3L75DMScWzt80sybasnqRYr7PsSNq+5LFNMZOJeirrP53T9gdOTxWq9pN9ZGwNhl3L75kto8emkBqE71sl6vNyb5ME3ff0cqB6IPUzJ/l3SqVzMjO3+JKKiwtmcXop8nlRlfP6YNiX4jiJLPTwsATQetXujrU7Kd8xG9BCNjz93BtCYlDIWSeZKPXLi36fkW05W6Bw2DOES/Q3HvDmx4ND72tTCOJoFWfTPrh07lxhU/AybWEH1WciCtnaTMokvwuuiFuuNLwscYS7lYRPQRkCTbbyZ3HRzsqfU8OumXGPt35NrNmLkbyegoazMQr0041oojfv+OPID6ViTiS/w7SaXDiXWYzxqi6jZsdROgjWy/mUyDg4a1yyrEbohKaS/G2IZMV1VsYFC/iju+vSSZ53Fk/V1HFkCqQt8Kx2fuOx6RM8f2ojyo8qze4h0YGeKGy55hTX84pdWmh4vq8a7d7mEqlYfJtBm0NndDRJJ2efZ4fOoaCgVP/9Zg7gJow9akSsLZK1FdShw3m36hpDJCVH4a6wcAaWT5zXQqFDxDQwGF1XsxZiNRJWkDow0u5EhnQzy/T/4LmSOd8noEAaTC9rvrecBXkG0Lar1+mkCQkOTPyL9w/UVb6X8sKf2ZLfTZXYnJ5WQT1Uot8V7qg1sMUQWM/DcWHPe2JOV1qZ17AMpvsRQKMevveztGlhNVac5JVtMDyqURTPAFABYu98wmGuxx9D8WcMsFP0PsFszYBp0i+Dgm19GG6DvIq2HhwiOmCx05AC3tENb0h6jtJtu+gDh2TaVuKCQjtvUJbuz6Nvm8oYfZBSBIUl4B8AOUR3cSjhtiZ6gUFWvfxCu/81Z6ehz5Pjt3ADQ0FNB7VsTrTnoTxnRRKWnTqafWCtWKgt4OJHO6ZsHIgAPoY+cnczTWrvouwqNJFWtjorjBxTG59mOI9dIjmal4ZAC0a4XS3x+icjnZtmOIIwdN1oGL8Yj8O+r+HlU5pNleM4FUkzFWSS/sr1AeLScDfRsqpEkyFvRt7Fh0CoXCERncMvUAyucDesRRPe5UvLuqxn1kQmtW/RRrV1fo6xNmM3V1OfoQKvotjP0pJmD//DEscdXR1nEyxq9GVdjWrbMbQLVwYfJ75mLa5p1AXHU01ShTk7LmOHqKzKK7ADnSbvyp4EN0Inz4olFUBoirMWZs4r0RKhXF+fex7u7jKYif6lGaUwugj9aG2X7mvuOJ4/cQVRVMk1xEfNImVz5J71lFQJkL1COOfN6Q9p/D++cxZuyBtMQVR9v812IzqxILbmqbZ00tgPpqN92Z82ib/zqiStxUwaAmDZ6pVp4hCgZn2+z1g+9bn9K7cg8igwd46sUIUUVR7eWTQ0c1uqHNPgDVGk3eMdCO6jtwMROquEhnBK9/zZ92PTcT2+G+PNFfA4Wa23DOvcBiTXShbMdZhPFZjdfPOgDVLylacDzGvo1q0TdteSEQRx7v/rHGkeYWB6qDYu0FvwB/d1JLr+PHJsQRoO+jvz+cnSKsfooMl5LO1pxizXAgjUmnDS6+j+q+p5nzpOsTa2QslxFDtQLGXAUnv2oqvdJTqwN9+fEcyLVUyqA0O54JbCjgB/lIz56GKJx7lIDi+R0/IK5sxRgZV/4Dig0NZb12Kh2rUyjCVNi940xSqdPxrjnfj6rHhpbi3ieB7wJJ1t4cZT0AfOx9ZTDrSWeFsbmbIiR6pbuO/GO52QcgEQXbi/e+6bCF4si2CcZ8hd+k/pO8mmnX62dKIaSCKrj4n6mUn8WYsR3vJUm8D4/jqOcvnaoUjykCkArrNi5GuQLvmx1R4LHWUhrdSewfTNI1thjmMtVFt9EdePd10mP7K46R+coNU1VHb6bk1CCKhO/FBh1N5zyrOnIdhjgawu95tJG9OOd16Lxh7eoKau+vpXm8QN8xgsqZ3Hb/7zYMlxkLoPqQkTuGlgA3IU16j1UVkYDivhhj7+NDPSU2bAjmqPI8nvr6atxI/4PSyHOICRhbhOhjsKYNI3+cvH6LnbkAqi/eRx8nCI/DuebDFums4N3jmPJQkr24psV9AH4ymEToCfbi/bNYK41m5fXDZ0MBVvH5+xZRWOEOJxc6fADqHrAUumLWb/49lMsbF9cUflQJUiDyc2647FcMbbGwxZDPmznpRFRNBs3UjQgRxZVfiZhX4WJNyrvHWmMRGHMsleBqED2cXOjwZfRfOJwUyUEvqfSiJDl8AmkbSS34Ej45dBRdXc81ni8USKpPtxg6dynbtmkyHXkWibd83tDZKWxbLLDCI+Ibus6t389ii7+D0Y+SSndQKbkXjDwXvPNk2lKUR3+f/v5+lqEUZhKABgYs3d0x0cmduOhCpNEswDS9rtII2GAFEn+N9Zs/jzM/J452Ajv5sIyOk/t5DEsfC1i2T9lVB9UMSfVQFXoGDactFpZ2CNv36QEFAh/fNJ82XoWXU2D0UtBrCNMh5aImDkXc+KC0QFQF5HWUT7iArq776O8P6e2NZgaAFncnyvO6TVcTZo6nWvGomKbbAWjSORDnlTB4C9n2t7B3OCbNj1GzjU9v2kYgT+L5NeKf5sZV2+EFgOl/LGT7U8LSYWXhQs+2bqUPPSKKuKrQ1ycNrrK0Q1iYEYYfVkSiA0zxj2+aT86diJeTEHMqwpl4PY+O+UuIIygXPdVKhDGKDVJYC9XqWINMiCNHtu0oyqNXono/fVvqxfWTev2Tr0/k1dCHctt9S7Dmm2Q73kB5JAZpFqweRQmsTcYfaQXVCEgThCFhGsIUVIpQLT+N8iRingB9Eqe/wEc/xwdP8eGLRl/0Rm7YGiQ3r5xsZD15vXNX8nNcVl/fWOtHx2dA9u1XarshETfACuCJDmH7U0LnabDtJ8C2+LdyxFsHsqQWHo9wEl5PBvNqvP8djCzD2lPIzYOoQhL+8RVUFSOCTaVJZ2F0z3+g7ER4PSL7JzkqjlTKUi79EvFv5+bVP2ZgwEx2CvDkA6jOKtc/8H7C7HqiSgjeNv1VtlbJ69yTiLSTSi8hlU0AE1U8UKn5JgMCGxKEEKYTnak4Ogr8GvS/ENkB/BLlCQxPkeK/2B7spNBVnnIONKCWnVsWo7IYjY9D9UTgRESPBVmM6hLgWFKZV5DJQVxNRFAcVYEIVZvoj5Imk00U5WLxUYR/Qt39WN2D2rtJZU+lXNovzlQdmTZLpfhRblr5fxgYsPS8000mE5JJZ9UAGzbPo8ydtHX8PsW9EUhzKQbGgPdPYu0fUao+S+BT2OwiND4NeDOqK2mb94pkgyNQF9dMWEUwiA0IQgiCZF5GpQRRdRR4HnQfKiPACOqfw5r/JPa7MWYPYvZAtJdY9mLZg8UREyOuRBgq6iKioEpK2ygDYTpAi1mMCOqzkJ4H8TzUzEN8B475iC5EzDGILEK1HaUNtA2Yh7CAdC4gSIF3CfjjCLxzQGJ2C5Z0ziTVGD7Zm5G9O8Hcg/AtKuUf8eHLftXYu/UPrMeGNyZWWf3eakw6F1AaeYQw280H3/o03QOTGg6aXADVh8N9dtOFxNyNSArvpSnrS+o9k3QVN1646YD/3zHUjq8uxphT8FwEeglh+pRk2o3Wp/3tF4GiCmIwxmBsUslqTNIpxbvklMexAjFIhBCjGiNEqGjN6en2i1XVxNpRam1WEq4qalEJQEMgQAhAAmwAQQqs2b82X3+4pK8j6hEEFQE1NS4DqRRUq6Oo/gneP47Rk7HpXxGVn8bve5YP9ZQa1hqdAWyLmX/mazGZIdLpxVTHtEdWH5PtEEoj17F21ZcTLjQtAaTJxedVWPTAp2hfsJaRPRHSDPdRxQZCHG9i7apViZnel+gZnYMHlu4MDFh2tLcRhyeQllV4vwLlXEQWAYKY2hRkaXx8ohvo/jyssf9HajshLwLqsVul45Y8/vcxn538TJ5Q0QY46odExjzqa9v/GUWEe1C5nZsu/N5vNfMTl4Yfd3DXb/oqNugZPxJUYzJtAcXRu0lVr+X6y4YbEYJpZYXlEQp4Fj94Gj54B6WRCQxIEU2qDdynko2pd9kojAdo7fDXALUX+HHtcSvrNqaJ0ycTuNej7nV4TkXkBJSlQDrhDFggSHKRvAGT3FSB/aAz48zBA87IC4/eWOBJHaz19ao0OI96n3TZ8A6PA3EIEfAMqj8D86+Y+Ae40qPccuXuA8JBdfVAxu5Pnbb4mlv4duLocmyQxTfOnKVcjAnDy4n1DOBBegZfJAh7pDlQ3VRd+KY1zFv4OUZ2V4FUE+9TjAH1PyVdfgO9VxQn3dz89OajybljiM1RxLIEdDHC/EQvkXmg7aBtqHTUdJR0ArQxiBGRBHh6oNUo4lD1GIlRSngtYygjUkTZg+ouhJ1Y2UXMTvC7qAbPccJvnp40cZLPJxUvn37gEYLgDfgxYSMlIpMLKY3cydJjP0DP6dXJ2mOZRPGlfPZ7C4lK9xKGv0ccaVMTdlQd2XZLqXgDay/8zKQp8mNN7slyKn5hKMPe0vhNv2l1tekg8YvtW75PGm4CqXHjQ71uEVj/nfdg5G/HcKBacBow4V6i6FxuWfXTyRJjkyPC6i6qqPR6MtmzE1OyiSbhiiZlKeXf4PTecSz7kI+E6IHypyb++vqkoVcxxncz1n9Tp4XLPWNnLG3rVt5bcyGMpT4VBgYNw8MGlo/5x1ZYtkzZUvuzc5cySDJMpq9PG2utd5QtvMxYQ/26c/u+QbHtk4gsHqPvJRZZJjMf795CPv+zWnhkGomw/v6Q8on9pHPXUilrk/VeEW3zQkb3rOP51EeOiI9mInv1YrHgl8M1Dhete+BThKmbcbE2WuYonsAKUXUT4q9g7erKZHzV5EXjZdnR2PAqKmVBmvhcRRExVCtVHN+i0FWezsNlE1+THPiYXuCpN2O4M3EVjJn+IxicgzB9Hpp71WQxj8m7YRV/JUE4r6YPNOH3wRGmLJXy47SnnqBFkwfy4WOfwLnNBKHAuN5JirE5TPTfJ8tImRwA5fMGdR8krirND4dTwrRizCMs2LUj0QP6WhmHk8GF+jojjPkcqSwvmLlhkvljfICPD8yfBgCqWTzzzzkf5JQJJ3ulMoJhe9Jha4Z2mJ92PEhrCrV/hNLIkxhrx3Eh9UJgF5Odf/04q/WIAKhugtrgOsa0M27SavBE5T04fSaxUgaldfcng//UtvGGlTtQ9xUybYKqe5HX3MBf3d92ZDlQoU/5f//UAbqq1nbk4AhSHOkc4B9lz3NnsnblFwFmbaexI6EHdQ9YRJQgfQ+lkXISBBxzup0DY5eQNrfURqPbqQdQtyZjBfbl3gUyH+eadAtokrLhzWP8yWVP0ffFdOueTzINdCc1YXHxZ3j3ddrabaNZeSLGlCBl8P693Da0YJw6MmUAOq0vcfhZ3kGYCsd5Pl8KPUYspZEKIk+iKix9XYvzTL4Y02Rkwuq9iHwbF1cRZJzvKq4oYep4AvdBenrcoXa8PzQA5fOGvj7HHfedjPL6mkxtRgHyhBnF+adR/wAiyprlLQAdDururo9PH6K47zHSOQsaN5QgVSVIpfB6BbcNLWDhU4dUyXqIHKgzKfKLzTXYIEnwaq5Zgqm5tH7Ezat+zoDayXKpt+hFjJQBtdzQ9QxB8O2ag9GM06SjMhg5jTC+lJ4eR99gePgBpCqwLWbdxjTCBaTSIep9E+9TglColEbw8g8ALN7SsrwOKw0mAiuO/55ycRuZNrOfCyE458jm2vFcASr8ZHDCRYgTB1DfFkuh4DGZFUBnMqKgSbe4tQBPMTx8N/mhgK5ZNN9iOlJPj2NoyHLLJf+BlS8TVQDZP7gFAa+KciKf2HQMg4NJW+HDCqCltYi1j68g276IOGpuRIExQrWsGPkHCj3VRhVEiw4vdW1JWv+mFn0KFz9EOivj0k/UC/iAeS51KB8/MQANDFh6z4pYt/k0RLpodrhOEoMBZTeZ9jsBobu7pftMCRU8py0Wes+K8HIb1fJeTFDzC6mhUlZMcAaRXZkwiK328AFoeDipT8e/i2z7a6mU4ibTVpPUTmEj7z/3WfJ5aXXamEoMdSVjEG5Z9XW830YQ1GsDBNSRSgvIH3L7Q0vpPSuaSLPy5gHUPWDp7Y1YdMGpWPtOoopvutZdBJxTlDuSC2oFTaechodN0l9Sy40MxYQCyqMx2bazcSPvZmDActripseKNwkgFU7bptw6kMUXP0g6t6xW5NccUo3xwPdZu+qHNUS1ADTVtH1ZLXfJ/CKJGhjfUKRFDFE1JpW5Phnc0hU3O1a8OQDla3Mp7II3kut4N+XRYm3Oedx4KO7FHz7GBAbjPz4nW7NMGzFW6xNkgk/g4t2EoUW1mtw7UaJqjA1Owsf/gyENKPQ11d2sSQ7UV/vpj6Z93kJSmRzpXEg6F5DOBqSyAem0JZUa/whDS6YtoFr5KZLe0tJ7jiTVMihv6HoSQy8ufpp5i1Jk2gLSGUsqkyGuQvu8a3l8c0/j9QdVbpv8dlD47D0LKOsFBNlO1L8SxCLkUA2BzAElzILD2ixR9DmGv//NOTBdZ/pTXg0F8dzxnU68ngN6BsgCVDtADUEKosqTyKs/wtpllckC0IuY9P+WYsevhUxs2ZsWUs6SCQ/8PFcxPPvonhZ4phOIajVkAPmBFO3zQ5wJSI8IlUhpWxjw3IXDkz9Gvd5qrUWzgxNNgk76/wFpTbUoTeQf5wAAAABJRU5ErkJggg=="; // real official Albedo logo, embedded
      StellarWalletsKit.init({
        network: Networks.TESTNET,
        theme: orbitTheme,
        authModal: { showInstallLabel: false, hideUnsupportedWallets: false },
        modules: [albedo],
      });
      return StellarWalletsKit;
    })().catch(err => { kitPromise = null; throw err; });
  }
  return kitPromise;
}

/** Warm the bundle in the background (idle / hover). */
export function preloadWallet() { loadKit().catch(() => {}); }

function selected(kit) {
  try {
    const mod = kit.selectedModule;
    return { walletId: mod.productId || "albedo", walletName: mod.productName || "Albedo" };
  } catch (e) { return { walletId: "albedo", walletName: "Albedo" }; }
}

/** Open the kit picker (Albedo only) and connect. {address, walletId, walletName}. */
export function connectWallet(opts = {}) {
  // v56 connect-wallet-only (Chinonso 2026-12-31): Albedo public_key
  // with NO token and NO separate sign-in message. The connected
  // address is the identity for spaces/profile/invites/chat in this
  // hackathon MVP. Money/trustline transactions still sign in Albedo.
  // window.open runs synchronously here, inside the tap gesture.
  const p = albedoIntent("public_key", {}, opts);
  return p.then(res => {
    if (!res.pubkey) throw new Error("Albedo did not return an address.");
    try { localStorage.setItem("orbit_albedo_addr", res.pubkey); } catch (e) {}
    return { address: res.pubkey, walletId: "albedo", walletName: "Albedo" };
  });
}

/** Restore the kit's persisted session on reload. Result or null. */
export async function restoreWallet() {
  // v56: connected address is identity. Kit session first; if the kit
  // has none (empty address, not an error), fall back to the saved
  // Albedo public address so refresh reconnects without a popup.
  // Signing money/trustline transactions still prompts in Albedo.
  try {
    const kit = await loadKit();
    const { address } = await kit.getAddress();
    if (address) return { address, ...selected(kit) };
  } catch (e) { /* fall through to saved address */ }
  try {
    const a = localStorage.getItem("orbit_albedo_addr");
    if (a) return { address: a, walletId: "albedo", walletName: "Albedo" };
  } catch (e2) {}
  return null;
}

/** Sign a transaction XDR in Albedo. Returns signed XDR.
 * v57: direct Albedo `tx` intent — v56 connect uses public_key directly
 * and never calls kit.setWallet(), so kit.signTransaction threw
 * "Please set the wallet first" on trustline/Sign Budget/lock/claim/
 * reclaim. Direct intent needs only xdr + pubkey + network; app submits
 * the signed envelope to Horizon itself (submit:false). */
export function signTransaction(xdr, address, networkPassphrase, opts = {}) {
  if (!address) return Promise.reject(new Error("Connect Wallet first, then retry signing."));
  const network = /Test SDF/i.test(networkPassphrase || "") ? "testnet" : "public";
  return albedoIntent("tx",
    { xdr, pubkey: address, network, submit: false },
    { ...opts, expectPubkey: address })
    .then(res => {
      const signed = res.signed_envelope_xdr || res.signedTxXdr;
      if (!signed) throw new Error("Albedo did not return a signed transaction. Tap Retry to sign again.");
      return signed;
    });
}

/**
 * Sign a message via Albedo's native sign_message intent.
 * v53: Stellar Wallets Kit's Albedo module THROWS on signMessage, so the
 * approval popup never opened. Albedo supports sign_message via the
 * @albedo-link/intent protocol v3 — implemented here directly.
 * v54 (albedo.link/confirm not loading on mobile): follow the official
 * @albedo-link/intent transport exactly and harden the handshake:
 *  - message listener is registered BEFORE window.open, so a fast/cached
 *    Albedo page can never post its "ready" handshake before we listen;
 *  - only official sign_message params are sent ({message, pubkey});
 *    v53 also sent a non-official `binary:true` field, now removed;
 *  - official dialog features (named auth.albedo.link, scrollbars=0);
 *  - if the ready handshake is missed, the intent request is re-sent
 *    every 4s (same __reqid) until Albedo answers;
 *  - if Albedo never becomes ready within 15s, reject with code
 *    "albedo_not_loading" so the UI can show Retry / same-tab fallback
 *    instead of leaving the user staring at a blank Albedo tab;
 *  - opts.onStatus(state) reports "opening" | "waiting" | "ready" so
 *    OrbitEscrow can show its own Opening Albedo loading screen.
 * IMPORTANT: window.open still runs synchronously in this call, before
 * any await, so a tap on "Approve sign-in" keeps its user-gesture popup
 * permission on mobile Chrome.
 * Returns {signature, signedMessage, pubkey, originalMessage}.
 */
export function albedoIntent(intent, params, opts = {}) {
  const address = opts.expectPubkey || null;
  const onStatus = typeof opts.onStatus === "function" ? opts.onStatus : () => {};
  const reqid = "orbit-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10);
  let dialog = null, settled = false, ready = false, intentSent = false;
  let closedPoll = null, handshakeTimer = null, retryTimer = null, overallTimer = null;
  let resolveP, rejectP;
  const promise = new Promise((resolve, reject) => { resolveP = resolve; rejectP = reject; });
  const cleanup = () => {
    window.removeEventListener("message", onMsg);
    clearInterval(closedPoll); clearTimeout(handshakeTimer);
    clearInterval(retryTimer); clearTimeout(overallTimer);
  };
  const done = (fn, v) => {
    if (settled) return; settled = true; cleanup();
    try { if (dialog && !dialog.closed) dialog.close(); } catch (e) {}
    fn(v);
  };
  const sendIntent = () => {
    if (settled || !dialog || dialog.closed) return;
    try {
      dialog.postMessage({ intent, ...params,
        __reqid: reqid, __albedo_intent_version: 3 }, "https://albedo.link");
      intentSent = true;
    } catch (e) {}
  };
  const onMsg = (ev) => {
    if (ev.origin !== "https://albedo.link") return;
    if (dialog && ev.source && ev.source !== dialog) return;
    const data = ev.data || {};
    if (data.albedo) { // transport ready -> send intent request
      if (!ready) { ready = true; clearTimeout(handshakeTimer); clearInterval(retryTimer); onStatus("ready"); }
      if (!intentSent) sendIntent();
      return;
    }
    const res = data.albedoIntentResult;
    if (!res || res.__reqid !== reqid) return;
    ready = true; clearTimeout(handshakeTimer); clearInterval(retryTimer);
    if (res.error || res.code) {
      const e = new Error(res.message || res.error || "Albedo approval was declined.");
      e.code = res.code; return done(rejectP, e);
    }
    if (address && res.pubkey && res.pubkey !== address)
      return done(rejectP, new Error("Albedo signed with a different wallet (" + res.pubkey.slice(0,4) + "…) than the connected wallet. Connect with the connected wallet."));
    if (intent === "tx") {
      if (!res.signed_envelope_xdr)
        return done(rejectP, new Error("Albedo did not return a signed transaction. Tap Retry to sign again."));
      return done(resolveP, res);
    }
    if (intent === "public_key") {
      if (!res.pubkey)
        return done(rejectP, new Error("Albedo did not return an address."));
      return done(resolveP, res);
    }
    if (!res.message_signature) return done(rejectP, new Error("Albedo did not return a signature."));
    done(resolveP, { signature: res.message_signature, signedMessage: res.signed_message,
      pubkey: res.pubkey, originalMessage: res.original_message });
  };
  // Listener first: no missed-handshake race on fast/cached Albedo loads.
  window.addEventListener("message", onMsg, false);
  onStatus("opening");
  const w = 480, h = 600;
  const dualScreenLeft = window.screenLeft !== undefined ? window.screenLeft : window.screenX;
  const dualScreenTop = window.screenTop !== undefined ? window.screenTop : window.screenY;
  const currentWindowWidth = window.innerWidth ? window.innerWidth
    : document.documentElement.clientWidth ? document.documentElement.clientWidth : screen.width;
  const currentWindowHeight = window.innerHeight ? window.innerHeight
    : document.documentElement.clientHeight ? document.documentElement.clientHeight : screen.height;
  const left = ((currentWindowWidth / 2) - (w / 2)) + dualScreenLeft;
  const top = ((currentWindowHeight / 2) - (h / 2)) + dualScreenTop;
  dialog = window.open("https://albedo.link/confirm", "auth.albedo.link",
    `height=${h},width=${w},top=${top},left=${left},menubar=0,toolbar=0,location=0,status=0,personalbar=0,scrollbars=0,dependent=1`);
  if (!dialog) {
    const e = new Error("Albedo approval popup was blocked by the browser. Tap Retry and allow popups for this site, or open Albedo in this tab.");
    e.code = "popup_blocked"; done(rejectP, e); return promise;
  }
  try { dialog.focus(); } catch (e) {}
  onStatus("waiting");
  // Handshake retry: if Albedo loaded before/while we opened, its ready
  // message may already have passed; re-sending the intent (same reqid)
  // wakes the transport without creating a second request identity.
  retryTimer = setInterval(() => { if (!ready) sendIntent(); }, 4000);
  handshakeTimer = setTimeout(() => {
    if (ready) return;
    const e = new Error("Albedo is not loading. Do not keep reloading the blank Albedo tab — close it, come back to OrbitEscrow and tap Retry. One approval connects your wallet.");
    e.code = "albedo_not_loading"; done(rejectP, e);
  }, 15000);
  closedPoll = setInterval(() => {
    if (dialog.closed) { const e = new Error("Albedo approval was closed before signing. Tap Retry to try again."); e.code = "user_closed"; done(rejectP, e); }
  }, 700);
  overallTimer = setTimeout(() => done(rejectP, new Error("Albedo approval timed out. Tap Retry to try again.")), 180000);
  return promise;
}

export function signMessage(message, address, opts = {}) {
  return albedoIntent("sign_message", { message, pubkey: address },
    { ...opts, expectPubkey: address });
}

export async function disconnectWallet() {
  try { localStorage.removeItem("orbit_albedo_addr"); } catch (e) {}
  try { const kit = await loadKit(); await kit.disconnect(); } catch (e) {}
}
